// The starter code against real servers: PostgreSQL and NATS from the images in our types, and programs that start and stop like in a cell.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { connect, type AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import pg from 'pg'
import { add, make, type Answers } from '../start/make.js'
import { answers, atEnd, build, noJava, postgres, run, topic, write, type Program } from './tools.ts'

const ask = (address: string, id: string, key = id) => fetch(`${address}/refunds`, { method: 'POST', headers: { 'idempotency-key': key }, body: JSON.stringify({ id }) })

export async function playPlatform(language: Answers['language']): Promise<void> {
  if (language === 'java' && noJava) return void test('java against real servers', { skip: noJava })

  // The app of test/apps/, made from the starter code: its files lie over those of the starter.
  const files = make(answers('api', { language }))
  for (const [type, component] of [['worker', 'worker'], ['job', 'job'], ['job', 'tidy']] as const) for (const [path, text] of add({ name: 'refunds', language, type, component }).files) files.set(path, text)
  files.set('app.yaml', readFileSync('test/apps/app.yaml', 'utf8'))
  for (const file of readdirSync(`test/apps/${language}`, { recursive: true, withFileTypes: true }).filter(one => one.isFile())) {
    const path = join(file.parentPath, file.name)
    files.set(path.slice(`test/apps/${language}/`.length), readFileSync(path, 'utf8'))
  }
  const place = write(files)
  await build(place, language, false)
  const app = join(place, 'build/app')

  const db = await postgres(), asked = await topic('asked', 'refunds-api', ['refunds-worker', 'refunds-mailer'])
  const server = new pg.Pool({ connectionString: db })
  atEnd(() => server.end())
  /** A database of its own for each test. */
  const fresh = async (name: string) => {
    for (let tries = 0; ; tries++) try { await server.query(`create database ${name}`); break } catch (error) { if (tries > 50) throw error; await wait(200) }
    const own = new pg.Pool({ connectionString: db.replace(/postgres$/, name) })
    atEnd(() => own.end())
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
    assert.match((await no.json()).message, /^This call came without a pass/)
    assert.deepEqual(await (await fetch(`${api.address()}/nothing/4111`)).json(), { message: 'There is nothing at this address.', page: 'https://github.com/pavedroads/product-api-refunds#readme' })
    assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', body: '{not json' })).status, 400)
    assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', body: 'x'.repeat(1024 * 1024 + 1) })).status, 413)
    assert.equal((await fetch(`${api.address()}/form`, { method: 'POST', headers: { authorization: 'Bearer nonsense' } })).status, 401)

    // An address says the same in every language, and a header that HTTP does not know stops nobody else.
    for (const [address, name] of [['J%C3%BCrgen%20M', 'Jürgen M'], ['a+b', 'a+b'], ['100%25', '100%'], ['a%2Fb', 'a/b']]) assert.equal(await (await fetch(`${api.address()}/hello/${address}`)).json(), name)
    assert.equal((await fetch(`${api.address()}/hello/%FF`)).status, 400)
    assert.equal((await fetch(`${api.address()}/far`, { redirect: 'manual' })).status, 500)

    const broken = await fetch(`${api.address()}/broken`)
    assert.equal(broken.status, 500)
    assert.ok(!(await broken.text()).includes('invented') && !JSON.stringify(api.lines).includes('invented'), 'the text of an error goes nowhere')
    assert.match(api.lines.findLast(line => line.event === 'a call failed')!.at, /^(src\/api\.ts|Api\.java):\d+/)

    const reply = await fetch(`${api.address(1)}/callbacks/card-processor`, { method: 'POST', body: '{"state":"paid"}' })
    assert.deepEqual(await reply.json(), { caller: 'partner/card-processor', letters: 16 })
    assert.equal((await fetch(`${api.address()}/callbacks/card-processor`, { method: 'POST' })).status, 404, 'not at the front door')
    // The address says card-processor, and the signature does not. So the line does not say that they knocked.
    assert.equal((await fetch(`${api.address(1)}/callbacks/card-processor`, { method: 'POST' })).status, 401)
    await api.until('a stranger at the door for partners', () => api.lines.some(line => line.event === 'call' && line.route === 'POST /callbacks/card-processor' && line.status === 401 && line.caller === 'nobody'))
    assert.deepEqual([(await fetch(`${api.address()}/health`)).status, (await fetch(`${api.address()}/ready`)).status], [200, 200])

    // LISTEN_ON: only this address of the computer answers. Without it every one does.
    const other = (program: Awaited<ReturnType<typeof run>>) => fetch(`${program.address().replace('127.0.0.1', '127.0.0.2')}/health`)
    await assert.rejects(other(api))
    const there = await run(t, app, 'api', { LISTEN_ON: '127.0.0.2' })
    await there.line('ready')
    assert.equal((await other(there)).status, 200)
    await assert.rejects(fetch(`${there.address()}/health`))
  })

  test(`${language}: an api that is open to agents and looks at no key does not start`, async t => {
    const desk = await run(t, app, 'desk')
    assert.equal(await desk.ended, 1)
    assert.match(desk.lines.at(-1)!.event, /nobody looks at their keys/)
  })

  test(`${language}: somebody who sends half a call does not hold up a stop`, async t => {
    const api = await run(t, app, 'api')
    await api.line('ready')
    const slow = connect(Number(new URL(api.address()).port), '127.0.0.1').on('error', () => {})
    t.after(() => slow.destroy())
    slow.write('POST /form HTTP/1.1\r\nhost: x\r\ncontent-length: 100\r\n\r\nx')
    await wait(300)
    const start = Date.now()
    api.stop()
    assert.equal(await api.ended, 0)
    assert.ok(Date.now() - start < 25_000, `it took ${Date.now() - start} ms, and the platform waits 35 s`)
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
    const second = await run(t, app, 'tidy', { DB_URL })          // another job of the same app, made from the same starter
    assert.equal(await second.ended, 0)
    assert.deepEqual((await rows('select component from days order by component')).map(row => row.component), ['job', 'tidy'])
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
    let away = true
    const outside = createServer(async (request, reply) => {          // plays the collector of traces, and payments
      let text = ''
      for await (const part of request) text += part
      if (request.url === '/v1/traces') {
        seen.push(...JSON.parse(text).resourceSpans.flatMap((one: any) => one.scopeSpans[0].spans.map((span: any) => ({ ...span, by: one.resource.attributes[0].value.stringValue }))))
        if (seen.some(span => span.by === 'refunds-worker')) gotSpans()
        return reply.end('{}')
      }
      const key = request.headers['idempotency-key'] as string
      holds.push(key)
      reply.writeHead(key === 'pay-no' ? 500 : away ? 503 : 200).end('{}')
    }).listen(0, '127.0.0.1')
    await once(outside, 'listening')
    t.after(() => outside.close())
    const other = `http://127.0.0.1:${(outside.address() as AddressInfo).port}`
    const more = { DB_URL, PAYMENTS_URL: other, OTEL_EXPORTER_OTLP_ENDPOINT: other }

    // The database of the version before: its table knows no address yet, and one call has its answer already.
    const digest = (id: string) => createHash('sha256').update(JSON.stringify({ id })).digest('hex')
    await rows('create table answers (key text primary key, digest text not null, body json, at timestamptz not null default now())')
    const before = (id: string) => rows(`insert into answers (key, digest, body) values ('public ${id}', '${digest(id)}', '{"refund":"${id}"}')`)
    await before('r-early')

    const api = await run(t, app, 'api', { ...more, ASKED_URL: asked.of('refunds-api') })
    await api.line('ready')
    const first = await ask(api.address(), 'r-1')
    assert.deepEqual([first.status, await first.json()], [201, { refund: 'r-1' }])
    const again = await ask(api.address(), 'r-1')
    assert.deepEqual([again.status, await again.json()], [200, { refund: 'r-1' }], 'the same key and the same body: the same answer')
    assert.equal((await ask(api.address(), 'r-2', 'r-1')).status, 409, 'the same key with another body')
    const release = (id: string) => fetch(`${api.address()}/holds/${id}/release`, { method: 'POST', headers: { 'idempotency-key': 'one' } }).then(answer => answer.status)
    assert.deepEqual([await release('h-1'), await release('h-1'), await release('h-2')], [201, 200, 409], 'the same key at another address')
    // During a release the version before answers beside this one, with the table as it is now. Each of the two knows what the other one answered.
    await before('r-beside')
    for (const id of ['r-early', 'r-beside']) assert.deepEqual(await ask(api.address(), id).then(async answer => [answer.status, await answer.json()]), [200, { refund: id }], id)
    assert.equal((await ask(api.address(), 'r-other', 'r-beside')).status, 409, 'with another body')
    assert.deepEqual(await rows("select digest from answers where key = 'public r-1'"), [{ digest: digest('r-1') }], 'the version before looks at this alone')
    for (const key of ['', 'x'.repeat(201)]) assert.equal((await ask(api.address(), 'r-3', key)).status, 400, 'no key, and one that is too long')
    // One that is too big for a topic is refused at once. If one stands in the table all the same, the others go past it.
    assert.equal((await ask(api.address(), 'x'.repeat(1024 * 1024 - 60), 'big')).status, 413)
    await rows("insert into outbox (topic, key, message) values ('asked', 'far-too-big', jsonb_build_object('id', repeat('x', 1100000)))")
    for (let i = 2; i <= 12; i++) assert.equal((await ask(api.address(), `r-${i}`)).status, 201)
    await api.until('the one that is too big', () => api.lines.some(line => line.event === 'a message can not go out' && line.key === 'far-too-big'))

    // Both workers were away all this time. Each of them gets all twelve, and does its own part of the work.
    const start = () => run(t, app, 'worker', { ...more, ASKED_URL: asked.of('refunds-worker') }), done = (program: Program, key: string) => program.until(key, () => program.lines.some(line => line.event === 'message done' && line.key === key))
    const worker = await start(), mailer = await run(t, app, 'mailer', { ...more, ASKED_URL: asked.of('refunds-mailer') })
    for (const one of [worker, mailer]) await one.until('twelve messages', () => one.lines.filter(line => line.event === 'message done').length === 12)
    assert.deepEqual(await rows('select component, count(*)::int from work group by component order by component'), [{ component: 'mailer', count: 12 }, { component: 'worker', count: 12 }])
    mailer.stop()
    assert.equal(await mailer.ended, 0)
    await spans
    const call = seen.find(span => span.name === 'POST /refunds')
    assert.ok(seen.some(span => span.by === 'refunds-worker' && span.traceId === call.traceId), 'the trace goes from the call to the worker')

    // One that is broken, and one to which payments always says 500, do not hold up the next. After five times each is put aside.
    for (const id of ['broken', 'pay-no', 'r-13']) await ask(api.address(), id)
    await done(worker, 'r-13')
    for (const key of ['broken', 'pay-no']) {
      assert.ok(worker.lines.some(line => line.event === 'message failed' && line.key === key))
      await worker.until(`${key} put aside`, () => worker.lines.some(line => line.event === 'message put aside' && line.key === key))
    }
    assert.deepEqual([await asked.putAside(2), holds.length], [2, 5])

    // While payments gives no answer, the message waits. That is no failed try, and neither is a stop meanwhile, however often it happens.
    await ask(api.address(), 'pay-1')
    let last = worker
    for (let stops = 0; stops < 6; stops++) {
      await last.until('waits for an answer', () => last.lines.some(line => line.event === 'waits for an answer' && line.key === 'pay-1' && line.called === 'payments' && line.code === 503))
      last.stop()
      assert.equal(await last.ended, 0)
      last = await start()
    }
    away = false
    await done(last, 'pay-1')
    assert.deepEqual(await rows("select component from work where id = 'pay-1'"), [{ component: 'worker' }])
    assert.equal(await asked.putAside(2), 2)

    last.stop(); api.stop()
    assert.deepEqual(await Promise.all([last.ended, api.ended]), [0, 0])
    assert.deepEqual(await rows('select key from outbox'), [{ key: 'far-too-big' }], 'it waits for a person')
  })
}
