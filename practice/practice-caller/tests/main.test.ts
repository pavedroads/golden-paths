import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'

const main = new URL('../src/main.ts', import.meta.url).pathname

test('it calls all day, counts each answer, and sends no call twice', async t => {
  const numbers: string[] = []
  const other = createServer((request, reply) => {
    numbers.push(request.url!)
    reply.statusCode = numbers.length % 4 === 0 ? 500 : 200
    reply.end(JSON.stringify({ version: 'v1.0.0' }))
  }).listen(0, '127.0.0.1')
  await once(other, 'listening')
  const caller = spawn(process.execPath, [main, 'api'], {
    env: { PORT: '18151', LISTEN_ON: '127.0.0.1', CALLS_A_MINUTE: '1200', PRACTICE_APP_URL: `http://127.0.0.1:${(other.address() as AddressInfo).port}` }, stdio: ['ignore', 'pipe', 'inherit']
  })
  t.after(() => { caller.kill('SIGKILL'); other.closeAllConnections(); other.close() })
  await once(caller.stdout!, 'data')
  const get = async (path: string) => (await fetch(`http://127.0.0.1:18151${path}`)).json() as Promise<any>

  assert.deepEqual(await get('/health'), { health: 'well' })
  await assert.rejects(fetch('http://127.0.0.2:18151/health'), 'LISTEN_ON says 127.0.0.1, so no other address answers')
  await new Promise(done => setTimeout(done, 1000))
  const { answers } = await get('/seen')
  assert.ok(answers['v1.0.0'] >= 10, JSON.stringify(answers))
  assert.ok(answers['error 500'] >= 3, JSON.stringify(answers))

  const got = await get('/ask?times=100')
  assert.equal(got['v1.0.0'] + got['error 500'], 100)
  assert.equal(new Set(numbers).size, numbers.length)

  caller.kill('SIGTERM')
  assert.equal((await once(caller, 'exit'))[0], 0)
})
