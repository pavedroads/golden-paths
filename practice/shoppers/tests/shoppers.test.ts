import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { Cafe } from '../src/cafe.ts'
import { Calls } from '../src/calls.ts'
import { play } from '../src/play.ts'
import { soFar, summary } from '../src/summary.ts'
import { openShop } from './shop.ts'

/** Plays until the shop has seen enough, and not for a time. So a slow computer needs longer, and changes nothing. */
async function playUntil(cafe: Cafe, pressAgain: number, enough: () => boolean) {
  const hand = new AbortController(), played = play([cafe], { rate: 100, time: 60_000, pressAgain }, hand.signal)
  for (const end = Date.now() + 30_000; !enough() && Date.now() < end; await wait(5));
  hand.abort()
  return played
}

test('One refund for thirty payments, and a look at a page after each payment', async t => {
  const { seen, home } = await openShop(t), calls = new Calls()
  const count = (method: string, path: RegExp) => seen.filter(one => one.method === method && path.test(one.path)).length
  const played = await playUntil(await Cafe.signUp(calls, home, 'Corner Café (invented)'), 0, () => count('POST', /^\/payments$/) >= 70)
  assert.ok(played.payments >= 70)
  assert.equal(count('POST', /^\/payments$/), played.payments)
  assert.equal(count('GET', /^\/(money|payments.*)$/), played.payments)
  assert.equal(played.refunds, Math.floor((played.payments - 7) / 30) + 1)
})

for (const down of ['/payments', '/refunds']) test(`A call to ${down} that fails is counted, and never sent again`, async t => {
  const { seen, home } = await openShop(t, { down }), calls = new Calls()
  const played = await playUntil(await Cafe.signUp(calls, home, 'Corner Café (invented)'), 1, () => seen.some(one => one.method === 'POST' && one.path === down))
  const keys = seen.filter(one => one.method === 'POST' && one.path === down).map(one => one.key), tried = down === '/payments' ? played.payments : played.refunds
  assert.ok(tried > 0)
  assert.equal(keys.length, tried)
  assert.equal(new Set(keys).size, tried)
  assert.equal([...calls.counts.values()][0].failed, tried)
})

test('Somebody impatient presses again after the first answer, with the same key', async t => {
  const { seen, home } = await openShop(t), calls = new Calls()
  await playUntil(await Cafe.signUp(calls, home, 'Corner Café (invented)'), 1, () => seen.some(one => one.path === '/refunds'))
  const presses = seen.filter(one => one.path === '/refunds')
  assert.equal(presses.length, 2)
  assert.equal(presses[0].body, presses[1].body)
})

test('The summary is one line and names each address', () => {
  const counts = new Map([['payments.example:7080', { sent: 60, answered: 59, failed: 1 }], ['merchant-app.example:7080', { sent: 62, answered: 62, failed: 0 }]])
  assert.equal(summary({ payments: 60, refunds: 2 }, counts, 61), '60 payments and 2 refunds in 61 seconds. payments.example:7080: 60 sent, 59 answered, 1 failed. merchant-app.example:7080: 62 sent, 62 answered, 0 failed.')
})

test('In between it says how many calls went well so far, all addresses together', () => {
  const counts = new Map([['payments.example:7080', { sent: 60, answered: 58, failed: 1 }], ['merchant-app.example:7080', { sent: 62, answered: 62, failed: 0 }]])
  assert.equal(soFar(counts, 1, 85), '1 of 85 minutes: 120 calls answered, 1 failed')
})

test('Ctrl+C ends it well, with a summary', async t => {
  const { home } = await openShop(t)
  const program = spawn(process.execPath, ['shoppers.ts', '--at', home, '--minutes', '5'], { cwd: `${import.meta.dirname}/..`, stdio: ['ignore', 'pipe', 'inherit'] })
  let said = ''
  program.stdout.setEncoding('utf8').on('data', text => { said += text })
  while (!said.includes('Playing')) await wait(20)
  program.kill('SIGINT')
  assert.equal(await new Promise(done => program.once('close', done)), 0)
  assert.match(said, /^Playing customers of 3 invented cafés at .+ for 5 minutes\. Ctrl\+C stops it\.\nStopped by hand: \d payments and 0 refunds in \d+ seconds\. .+ failed\.\n$/)
})

for (const [wrong, says] of [[['--minutes', '1'], /Say where merchant-app is/], [['--at', 'http://a.example', '--rate', '30'], /1 at most/]] as const) {
  test(`It does not start with ${wrong.join(' ')}`, async () => {
    const program = spawn(process.execPath, ['shoppers.ts', ...wrong], { cwd: `${import.meta.dirname}/..`, stdio: ['ignore', 'ignore', 'pipe'] })
    let said = ''
    program.stderr.setEncoding('utf8').on('data', text => { said += text })
    assert.equal(await new Promise(done => program.once('close', done)), 2)
    assert.match(said, says)
  })
}
