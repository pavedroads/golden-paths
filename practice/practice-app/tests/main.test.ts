import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { after, test } from 'node:test'

const main = new URL('../src/main.ts', import.meta.url).pathname

const running: ChildProcess[] = []
after(() => running.forEach(one => one.kill('SIGKILL')))
let port = 18_100

/** Starts the app as the cluster does: one word, the name of the component, and settings. */
async function start(component: string, settings: Record<string, string> = {}) {
  const at = String(++port)
  const app = spawn(process.execPath, [main, component], { env: { PORT: at, LISTEN_ON: '127.0.0.1', VERSION: 'v1.0.0', ...settings }, stdio: ['ignore', 'pipe', 'inherit'] })
  running.push(app)
  await once(app.stdout!, 'data')
  return { app, at, get: (path: string, ms = 2000) => fetch(`http://127.0.0.1:${at}${path}`, { signal: AbortSignal.timeout(ms) }) }
}

test('it answers with its version, and knows which calls came twice', async () => {
  const { at, get } = await start('api')
  assert.equal((await get('/health')).status, 200)
  await assert.rejects(fetch(`http://127.0.0.2:${at}/health`), 'LISTEN_ON says 127.0.0.1, so no other address answers')
  for (const number of ['a', 'b', 'a']) assert.deepEqual(await (await get(`/call/${number}`)).json(), { version: 'v1.0.0' })
  assert.deepEqual(await (await get('/seen')).json(), { version: 'v1.0.0', calls: 2, twice: 1 })
})

test('with FAIL: 4 it fails 4 of 100 calls', async () => {
  const { get } = await start('api', { FAIL: '4' })
  const codes = await Promise.all(Array.from({ length: 200 }, async (_, i) => (await get(`/call/${i}`)).status))
  assert.equal(codes.filter(code => code === 500).length, 8)
})

test('with ILL and with HANG the platform can see that it is not healthy', async () => {
  assert.equal((await (await start('api', { ILL: 'yes' })).get('/health')).status, 503)
  await assert.rejects((await start('api', { HANG: 'yes' })).get('/call/1', 300), { name: 'TimeoutError' })
})

test('it finishes the call it has before it stops', async () => {
  const { app, get } = await start('api', { SLOW: '400' })
  const last = get('/call/1')
  await new Promise(done => setTimeout(done, 100))
  app.kill('SIGTERM')
  assert.equal((await last).status, 200)
  const [code] = app.exitCode === null ? await once(app, 'exit') : [app.exitCode]
  assert.equal(code, 0)
})

test('its job ends well, or badly when it should', async () => {
  for (const [JOB, wanted] of [['good', 0], ['bad', 1]] as const) {
    const { app } = await start('job', { JOB })
    assert.equal((await once(app, 'exit'))[0], wanted)
  }
})
