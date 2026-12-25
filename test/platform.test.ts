// The starter code against real servers: PostgreSQL and NATS from the images in our types, and programs that start and stop like in a cell.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { makeNode, postgres, run, topic } from './tools.ts'

const app = (blocks: string) => `apiVersion: pavedroads.dev/v1\nkind: App\nname: refunds\nowner: checkout\npurpose: Gives a customer their money back\ntier: critical\ndata: confidential\n${blocks}`
const db = await postgres()
const asked = await topic('asked', 'refunds-api', 'refunds-worker')
const fresh = async (name: string) => {          // a database of its own for each test
  const { default: pg } = await import('../start/node/node_modules/pg/lib/index.js' as string)
  const server = new pg.Pool({ connectionString: db })
  for (let tries = 0; ; tries++) try { await server.query(`create database ${name}`); break } catch (error) { if (tries > 50) throw error; await wait(200) }
  await server.end()
  const own = new pg.Pool({ connectionString: db.replace(/postgres$/, name) })
  after(() => own.end())
  return { address: db.replace(/postgres$/, name), rows: async (sql: string) => (await own.query(sql)).rows }
}

test('a call that is under way gets its answer before the program stops', async t => {
  const place = makeNode('api', { 'src/api.ts': `
    import { serve } from './platform/serve.ts'
    export const start = () => serve({ 'GET /slow': { action: 'anybody', answer: async () => { await new Promise(done => setTimeout(done, 800)); return { body: 'done' } } } })` })
  const api = await run(t, place, 'api')
  await api.line('ready')
  const answer = fetch(`${api.address()}/slow`)
  await wait(200)
  api.stop()
  assert.equal(await (await answer).json(), 'done')
  assert.equal(await api.ended, 0)
  await assert.rejects(fetch(`${api.address()}/slow`))
})

test('forms, headers, refusals and the door for partners', async t => {
  const place = makeNode('api', {
    'app.yaml': app('components:\n  api:\n    type: api\n    openTo: {public: [ask], partner/card-processor: [reply]}\n'),
    'src/api.ts': `
    import { serve, PARTNERS } from './platform/serve.ts'
    export const start = async () => {
      await serve({
        'POST /form': { action: 'ask', answer: ({ body, caller }) => ({ status: 303, body: { ...body, caller }, headers: { location: '/there' } }) },
        'GET /balance': { action: 'read', answer: () => ({ body: 'secret' }) },
        'GET /broken': { action: 'ask', answer: () => { throw new Error('an invented name') } }
      })
      await serve({ 'POST /callbacks/card-processor': { action: 'reply', answer: ({ caller, raw }) => ({ body: { caller, letters: raw.length } }) } }, PARTNERS)
    }` })
  const api = await run(t, place, 'api')
  await api.until('both doors', () => api.lines.filter(line => line.event === 'ready').length === 2)
  const form = await fetch(`${api.address()}/form`, { method: 'POST', body: new URLSearchParams({ amount: '500' }), redirect: 'manual' })
  assert.deepEqual([form.status, form.headers.get('location'), await form.json()], [303, '/there', { amount: '500', caller: 'public' }])

  const no = await fetch(`${api.address()}/balance`)
  assert.equal(no.status, 403)
  assert.match((await no.json()).message, /openTo: \{public: \[read\]\}/)
  assert.deepEqual(await (await fetch(`${api.address()}/nothing/4111`)).json(), { message: 'There is nothing at this address.', page: 'https://github.com/pavedroads/refunds#readme' })
  assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', body: '{not json' })).status, 400)
  assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', body: 'x'.repeat(1024 * 1024 + 1) })).status, 413)

  const broken = await fetch(`${api.address()}/broken`)
  assert.equal(broken.status, 500)
  assert.ok(!(await broken.text()).includes('invented') && !JSON.stringify(api.lines).includes('invented'), 'the text of an error goes nowhere')
  assert.match(api.lines.find(line => line.event === 'a call failed')!.at, /^src\/api\.ts:\d+/)

  const reply = await fetch(`${api.address(1)}/callbacks/card-processor`, { method: 'POST', body: '{"state":"paid"}' })
  assert.deepEqual(await reply.json(), { caller: 'partner/card-processor', letters: 16 })
  assert.equal((await fetch(`${api.address()}/callbacks/card-processor`, { method: 'POST' })).status, 404, 'not at the front door')
  assert.equal((await fetch(`${api.address()}/ready`)).status, 200)
})

test('each step runs once, however many copies start, and the version before still starts', async t => {
  const { address, rows } = await fresh('steps')
  const old = makeNode('job'), now = makeNode('job', { 'tables/0002-days-have-a-note.sql': 'alter table days add column note text;\nselect pg_sleep(0.3);\n' })
  const copies = await Promise.all(Array.from({ length: 5 }, () => run(t, now, 'job', { DB_URL: address })))
  assert.deepEqual(await Promise.all(copies.map(copy => copy.ended)), [0, 0, 0, 0, 0])
  assert.deepEqual(copies.flatMap(copy => copy.lines.filter(line => line.step).map(line => line.step)), ['0001-days.sql', '0002-days-have-a-note.sql'])
  assert.deepEqual((await rows('select name from steps order by name')).map((row: any) => row.name), ['0001-days.sql', '0002-days-have-a-note.sql'])
  assert.equal(copies.flatMap(copy => copy.lines).filter(line => line.event === 'the work of this day is done').length, 1, 'five runs, the work of one')
  const back = await run(t, old, 'job', { DB_URL: address })
  assert.equal(await back.ended, 0)
})

test('a job that is stopped half way counts as a failed one', async t => {
  const { address } = await fresh('half')
  const place = makeNode('job', { 'src/job.ts': `
    import { run } from './platform/job.ts'
    export const start = () => run(() => new Promise(done => setTimeout(done, 60_000)))` })
  const job = await run(t, place, 'job', { DB_URL: address })
  await job.line('started')
  job.stop()
  assert.equal(await job.ended, 1)
})

// One app with an api that asks and a worker that does. The worker fails on "broken", and calls payments for "pay".
const ASKS = `
  import { answerOnce } from './platform/keys.ts'
  import { sendLater } from './platform/outbox.ts'
  import { serve } from './platform/serve.ts'
  export const start = () => serve({ 'POST /refunds': { action: 'ask', answer: call => answerOnce(call, async query => {
    await sendLater(query, 'asked', call.body.id, { id: call.body.id })
    return { status: 201, body: { refund: call.body.id } }
  }) } })`
const DOES = `
  import { call } from './platform/calls.ts'
  import { once } from './platform/database.ts'
  import { work } from './platform/topic.ts'
  export const start = () => work('asked', (message, key) => once(key, async query => {
    if (message.id === 'broken') throw new Error('broken')
    if (message.id.startsWith('pay')) await call('payments', 'POST /holds', { key })
    await query('insert into work (id) values ($1)', [message.id])
  }))`
const both = makeNode('worker', {
  'app.yaml': app(`components:
  api: {type: api, openTo: {public: [ask]}, uses: [db, asked]}
  worker: {type: worker, calls: [payments], uses: [db, asked]}
resources:
  db: {type: database, purpose: Test, keep: 1 day}
  asked: {type: topic}
`), 'src/api.ts': ASKS, 'src/worker.ts': DOES })
const ask = (address: string, id: string, key = id) => fetch(`${address}/refunds`, { method: 'POST', headers: { 'idempotency-key': key }, body: JSON.stringify({ id }) })

test('from a call to the work behind it: once, in one trace, also after a stop, and a broken message holds nobody up', async t => {
  const { address: DB_URL, rows } = await fresh('works')
  const { promise: spans, resolve: gotSpans } = Promise.withResolvers<void>()
  const seen: any[] = [], holds: string[] = []
  const outside = createServer(async (request, reply) => {          // plays the collector of traces, and payments
    let text = ''
    for await (const part of request) text += part
    if (request.url === '/v1/traces') {
      seen.push(...JSON.parse(text).resourceSpans.flatMap((one: any) => one.scopeSpans[0].spans.map((span: any) => ({ ...span, by: one.resource.attributes[0].value.stringValue }))))
      if (seen.some(span => span.by === 'refunds-worker')) gotSpans()
    } else holds.push(request.headers['idempotency-key'] as string)
    reply.writeHead(request.url === '/v1/traces' || holds.length > 1 ? 200 : 503).end('{}')
  }).listen(0)
  t.after(() => outside.close())
  const other = `http://127.0.0.1:${(outside.address() as AddressInfo).port}`
  const more = { DB_URL, PAYMENTS_URL: other, OTEL_EXPORTER_OTLP_ENDPOINT: other }

  const api = await run(t, both, 'api', { ...more, ASKED_URL: asked.sender })
  await api.line('ready')
  const first = await ask(api.address(), 'r-1')
  assert.deepEqual([first.status, await first.json()], [201, { refund: 'r-1' }])
  const again = await ask(api.address(), 'r-1')
  assert.deepEqual([again.status, await again.json()], [200, { refund: 'r-1' }], 'the same key and the same body: the same answer')
  assert.equal((await ask(api.address(), 'r-2', 'r-1')).status, 409, 'the same key with another body')
  for (let i = 2; i <= 12; i++) assert.equal((await ask(api.address(), `r-${i}`)).status, 201)

  // The worker was away all this time. It gets all twelve.
  const worker = await run(t, both, 'worker', { ...more, ASKED_URL: asked.worker })
  await worker.until('twelve messages', () => worker.lines.filter(line => line.event === 'message done').length === 12)
  assert.equal((await rows('select id from work')).length, 12)
  await spans
  const call = seen.find(span => span.name === 'POST /refunds')
  assert.ok(seen.some(span => span.by === 'refunds-worker' && span.traceId === call.traceId), 'the trace goes from the call to the worker')

  // One that is broken does not hold up the next.
  await ask(api.address(), 'broken')
  await ask(api.address(), 'r-13')
  await worker.until('r-13', () => worker.lines.some(line => line.event === 'message done' && line.key === 'r-13'))
  assert.equal(worker.lines.filter(line => line.event === 'message failed').length >= 1, true)

  // While payments gives no answer, the message waits. That is no failed try.
  await ask(api.address(), 'pay-1')
  await worker.until('pay-1', () => worker.lines.some(line => line.event === 'message done' && line.key === 'pay-1'))
  assert.ok(worker.lines.some(line => line.event === 'waits for an answer' && line.key === 'pay-1'))
  assert.ok(!worker.lines.some(line => line.event === 'message failed' && line.key === 'pay-1'))
  assert.deepEqual(holds, ['pay-1', 'pay-1'], 'asked again with the same key')

  worker.stop(); api.stop()
  assert.deepEqual(await Promise.all([worker.ended, api.ended]), [0, 0])
  assert.deepEqual(await rows('select * from outbox'), [])
})
