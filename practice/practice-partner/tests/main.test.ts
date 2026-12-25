import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { test } from 'node:test'

const main = new URL('../src/main.ts', import.meta.url).pathname

test('it does the work once, however often the same ask comes', async t => {
  const partner = spawn(process.execPath, [main, 'api'], { env: { PORT: '18161', LISTEN_ON: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => partner.kill('SIGKILL'))
  await once(partner.stdout!, 'data')
  await assert.rejects(fetch('http://127.0.0.2:18161/health'), 'LISTEN_ON says 127.0.0.1, so no other address answers')
  const ask = (key: string, amount: string) => fetch('http://127.0.0.1:18161/asks', { method: 'POST', headers: key ? { 'idempotency-key': key } : {}, body: JSON.stringify({ amount }) })

  const first = await ask('refund-1', '20.00'), again = await ask('refund-1', '20.00')
  assert.deepEqual([first.status, again.status], [201, 200])
  assert.deepEqual(await first.json(), await again.json())
  assert.deepEqual([(await ask('refund-1', '30.00')).status, (await ask('', '20.00')).status, (await ask('refund-2', 'all of it')).status], [409, 400, 422])
  assert.deepEqual(await (await fetch('http://127.0.0.1:18161/seen')).json(), { asked: 5, done: 1 })
})
