// The starter code against real servers: PostgreSQL and NATS from the images in our types, and programs that start and stop like in a cell.
import assert from 'node:assert/strict'
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import pg from 'pg'
import { add, make, type Answers } from '../start/make.js'
import { answers, build, noJava, postgres, run, topic, write } from './tools.ts'

const ask = (address: string, id: string, key = id) => fetch(`${address}/refunds`, { method: 'POST', headers: { 'idempotency-key': key }, body: JSON.stringify({ id }) })

export async function playPlatform(language: Answers['language']): Promise<void> {
  if (language === 'java' && noJava) return void test('java against real servers', { skip: noJava })

  // The app of test/apps/, made from the starter code: its files lie over those of the starter.
  const files = make(answers('api', { language }))
  for (const type of ['worker', 'job'] as const) for (const [path, text] of add({ name: 'refunds', language, type, component: type }).files) files.set(path, text)
  files.set('app.yaml', readFileSync('test/apps/app.yaml', 'utf8'))
  for (const file of readdirSync(`test/apps/${language}`, { recursive: true, withFileTypes: true }).filter(one => one.isFile())) {
    const path = join(file.parentPath, file.name)
    files.set(path.slice(`test/apps/${language}/`.length), readFileSync(path, 'utf8'))
  }
  const place = write(files)
  await build(place, language, false)
  const app = join(place, 'build/app')

  const db = await postgres(), asked = await topic('asked', 'refunds-api', 'refunds-worker')
  const server = new pg.Pool({ connectionString: db })
  after(() => server.end())
  /** A database of its own for each test. */
  const fresh = async (name: string) => {
    for (let tries = 0; ; tries++) try { await server.query(`create database ${name}`); break } catch (error) { if (tries > 50) throw error; await wait(200) }
    const own = new pg.Pool({ connectionString: db.replace(/postgres$/, name) })
    after(() => own.end())
    return { DB_URL: db.replace(/postgres$/, name), rows: async (sql: string) => (await own.query(sql)).rows }
  }

  test(`${language}: a call that is under way gets its answer before the program stops`, async t => {
    const api = await run(t, app, 'api')
    await api.line('ready')
    const answer = fetch(`${api.address()}/slow`)
    await wait(200)
    const start = Date.now()
    api.stop()
    assert.equal(await (await answer).json(), 'done')
    assert.equal(await api.ended, 0)
    assert.ok(Date.now() - start < 3000, 'and then it ends at once')
    await assert.rejects(fetch(`${api.address()}/slow`))
  })

  test(`${language}: forms, headers, refusals and the door for partners`, async t => {
    const api = await run(t, app, 'api')
    await api.until('both doors', () => api.lines.filter(line => line.event === 'ready').length === 2)
    const form = await fetch(`${api.address()}/form`, { method: 'POST', body: new URLSearchParams({ amount: '500' }), redirect: 'manual' })
    assert.deepEqual([form.status, form.headers.get('location'), await form.json()], [303, '/there', { amount: '500', caller: 'public' }])

    const no = await fetch(`${api.address()}/balances/biz_1?day=today`)
    assert.equal(no.status, 403)
    assert.match((await no.json()).message, /openTo: \{public: \[read\]\}/)
    assert.deepEqual(await (await fetch(`${api.address()}/nothing/4111`)).json(), { message: 'There is nothing at this address.', page: 'https://github.com/pavedroads/refunds#readme' })
    assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', body: '{not json' })).status, 400)
    assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', body: 'x'.repeat(1024 * 1024 + 1) })).status, 413)
    assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', headers: { authorization: 'Bearer nonsense' } })).status, 401)

    const broken = await fetch(`${api.address()}/broken`)
    assert.equal(broken.status, 500)
    assert.ok(!(await broken.text()).includes('invented') && !JSON.stringify(api.lines).includes('invented'), 'the text of an error goes nowhere')
    assert.match(api.lines.find(line => line.event === 'a call failed')!.at, /^(src\/api\.ts|Api\.java):\d+/)

    const reply = await fetch(`${api.address(1)}/callbacks/card-processor`, { method: 'POST', body: '{"state":"paid"}' })
    assert.deepEqual(await reply.json(), { caller: 'partner/card-processor', letters: 16 })
    assert.equal((await fetch(`${api.address()}/callbacks/card-processor`, { method: 'POST' })).status, 404, 'not at the front door')
    assert.deepEqual([(await fetch(`${api.address()}/health`)).status, (await fetch(`${api.address()}/ready`)).status], [200, 200])

    // LISTEN_ON: only this address of the computer answers. Without it every one does.
    const other = (program: Awaited<ReturnType<typeof run>>) => fetch(`${program.address().replace('127.0.0.1', '127.0.0.2')}/health`)
    await assert.rejects(other(api))
    const open = await run(t, app, 'api', { LISTEN_ON: '0.0.0.0' })
    await open.line('ready')
    assert.equal((await other(open)).status, 200)
  })

  test(`${language}: each step runs once, however many copies start, and the version before still starts`, async t => {
    const { DB_URL, rows } = await fresh('steps'), next = `${place}-next`
    cpSync(app, next, { recursive: true, verbatimSymlinks: true })
    writeFileSync(join(next, 'tables/0002-days-have-a-note.sql'), 'alter table days add column note text;\nselect pg_sleep(0.3);\n')
    const steps = ['0001-days.sql', '0001-work.sql', '0002-days-have-a-note.sql']
    const copies = await Promise.all(Array.from({ length: 5 }, () => run(t, next, 'job', { DB_URL })))
    assert.deepEqual(await Promise.all(copies.map(copy => copy.ended)), [0, 0, 0, 0, 0])
    assert.deepEqual(copies.flatMap(copy => copy.lines.filter(line => line.step).map(line => line.step)), steps)
    assert.deepEqual((await rows('select name from steps order by name')).map(row => row.name), steps)
    assert.equal(copies.flatMap(copy => copy.lines).filter(line => line.event === 'the work of this day is done').length, 1, 'five runs, the work of one')
    const back = await run(t, app, 'job', { DB_URL })
    assert.equal(await back.ended, 0)
  })

  test(`${language}: a job that is stopped half way counts as a failed one`, async t => {
    const job = await run(t, app, 'long-job')
    await job.line('started')
    job.stop()
    assert.equal(await job.ended, 1)
  })

  test(`${language}: from a call to the work behind it: once, in one trace, also after a stop, and a broken message holds nobody up`, async t => {
    const { DB_URL, rows } = await fresh('works')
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

    const api = await run(t, app, 'api', { ...more, ASKED_URL: asked.sender })
    await api.line('ready')
    const first = await ask(api.address(), 'r-1')
    assert.deepEqual([first.status, await first.json()], [201, { refund: 'r-1' }])
    const again = await ask(api.address(), 'r-1')
    assert.deepEqual([again.status, await again.json()], [200, { refund: 'r-1' }], 'the same key and the same body: the same answer')
    assert.equal((await ask(api.address(), 'r-2', 'r-1')).status, 409, 'the same key with another body')
    for (const key of ['', 'x'.repeat(201)]) assert.equal((await ask(api.address(), 'r-3', key)).status, 400, 'no key, and one that is too long')
    for (let i = 2; i <= 12; i++) assert.equal((await ask(api.address(), `r-${i}`)).status, 201)

    // The worker was away all this time. It gets all twelve.
    const worker = await run(t, app, 'worker', { ...more, ASKED_URL: asked.worker })
    await worker.until('twelve messages', () => worker.lines.filter(line => line.event === 'message done').length === 12)
    assert.equal((await rows('select id from work')).length, 12)
    await spans
    const call = seen.find(span => span.name === 'POST /refunds')
    assert.ok(seen.some(span => span.by === 'refunds-worker' && span.traceId === call.traceId), 'the trace goes from the call to the worker')

    // One that is broken does not hold up the next.
    await ask(api.address(), 'broken')
    await ask(api.address(), 'r-13')
    await worker.until('r-13', () => worker.lines.some(line => line.event === 'message done' && line.key === 'r-13'))
    assert.ok(worker.lines.some(line => line.event === 'message failed' && line.key === 'broken'))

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
}
