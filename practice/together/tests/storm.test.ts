// The same day, and all goes wrong at once: at least a thousand payments by twenty customers at a time, while every program is switched off once, and so are
// the databases and the topics. The partners fall silent, messages come twice, and the payout job is switched off, and then runs twice at the same moment.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { Cafe, newBill, newWish } from '../../shoppers/src/cafe.ts'
import { Calls } from '../../shoppers/src/calls.ts'
import { partsOf, readApps } from '../src/apps.ts'
import { down, up } from '../src/run.ts'
import { atTheBank, readBooks, sum } from './books.ts'
import { morning, pounds, untilQuiet } from './morning.ts'
import { giveBack, pay, type Paid } from './people.ts'
import { sql } from './stores.ts'
import { doneAgain, holdAt, kill, killPayouts, pause, sendTwice } from './trouble.ts'

const CUSTOMERS = 1000, AT_ONCE = 20
const calls = new Calls(), paid: Paid[] = [], back: { payment: string; amount: number }[] = []
let cafes: Cafe[]

before(async () => {
  const { addressOf } = await up()
  cafes = await Promise.all(['Corner', 'Harbour', 'Station', 'Garden', 'Mill'].map(name => Cafe.signUp(calls, addressOf('merchant-app'), `${name} Café (invented)`)))
}, { timeout: 180_000 })
after(down)

test('A thousand payments by twenty at a time, while everything goes wrong: everybody hears how it ended', { timeout: 300_000 }, async t => {
  const programs = [...partsOf(readApps()).filter(({ component }) => component.type !== 'job').map(({ full }) => full), 'postgres', 'nats']
  let came = 0, isOver = false
  const customers = Promise.all(Array.from({ length: AT_ONCE }, async () => { while (came < CUSTOMERS || !isOver) await visit(came++) }))
  const trouble = async () => {
    for (const program of programs) await kill(program)
    const goOn = await pause('partners')()
    await wait(8000)
    await goOn()
  }
  await Promise.all([customers, trouble().finally(() => { isOver = true })])
  const presses = paid.reduce((all, one) => all + one.presses, 0)
  t.diagnostic(`${programs.length} programs were switched off. ${came} customers pressed ${presses} times, and ${back.length} got money back`)
  assert.equal(paid.length, came)
  assert.ok(presses > came, 'nobody noticed any trouble, so this test proves nothing')
})

test('Each café sees on its page what is on its way after our fee, also with hundreds of payments', async () => {
  const { payments, refunds } = await untilQuiet(60)
  for (const { business, look } of cafes.map(cafe => ({ business: cafe.business, look: () => cafe.look('/money') }))) {
    const mine = <T extends { business: string; state: string; amount: number }>(all: T[], ...states: string[]) => sum(all.filter(one => one.business === business && states.includes(one.state)))
    assert.ok(payments.filter(one => one.business === business).length >= CUSTOMERS / cafes.length)
    const fees = sum(payments.filter(one => one.business === business && one.state === 'taken').map(one => ({ amount: one.fee! })))
    assert.equal(/<p class="big">([^<]+)</.exec((await look())!.text)?.[1], pounds(mine(payments, 'taken') - fees - mine(refunds, 'done')))
  }
})

test('Every message comes twice, and changes nothing the second time', { timeout: 120_000 }, async () => {
  const before = await untilQuiet(60)
  await sendTwice()
  const later = await untilQuiet(60)
  assert.deepEqual(later.ledger, before.ledger)
  assert.deepEqual([await doneAgain('payments-recorder'), await doneAgain('refunds-sender')], [paid.filter(one => one.state === 'taken').length, back.length])
})

test('The payout job is switched off at the three worst moments, and then two run at once: each café is paid once', { timeout: 120_000 }, async t => {
  const files = () => sql('payouts', 'select name, taken_at from files'), booked = () => sql('ledger', "select entry from entries where starts_with(entry, 'payout:')")
  const ended = [
    // The file is made, and nobody else has it.
    await killPayouts(pause('files'), async () => (await files()).length === 1),
    // The bank has the file, and we never wrote that down.
    await killPayouts(holdAt('files', 'taken_at'), async () => (await readBooks()).partners.has((await files())[0].name)),
    // The first café stands in the ledger, and we never wrote that down.
    await killPayouts(holdAt('payouts', 'booked_at'), async () => (await booked()).length === 1)
  ]
  assert.deepEqual(ended, [137, 137, 137])
  assert.equal((await booked()).length, 1)

  const atOnce = await Promise.all([morning('payouts', 'payout-file'), morning('payouts', 'payout-file')])
  t.diagnostic(`two at once ended with ${atOnce.map(one => one.code).join(' and ')}`)
  assert.ok(atOnce.some(one => one.code === 0))
  assert.deepEqual((await untilQuiet(30)).payouts.map(one => one.business).sort(), cafes.map(one => one.business).sort())
})

test('The books still match, and they are what the customers saw', { timeout: 120_000 }, async () => {
  const books = await untilQuiet(30)
  assert.deepEqual(books.payments.map(({ payment, state, amount }) => `${payment} ${state} ${amount}`).sort(), paid.map(({ payment, state, amount }) => `${payment} ${state} ${amount}`).sort())
  assert.deepEqual(books.refunds.map(({ payment, amount }) => `${payment} ${amount}`).sort(), back.map(({ payment, amount }) => `${payment} ${amount}`).sort())

  assert.equal((await morning('payouts', 'payout-file')).code, 0)          // the bank says once more what lies there
  const check = await morning('ledger', 'daily-check')
  assert.equal(check.code, 0, check.said.join('\n'))
  assert.ok(check.said.some(line => line.includes(`the bank has exactly what our book says: ${pounds(atTheBank(books))} on `)), check.said.join('\n'))
})

/** Somebody pays, one of ten with an empty card, and one of twelve gets the money back. The bank says no to 5.13. */
async function visit(n: number): Promise<void> {
  await wait(Math.random() * 1200)
  const cafe = cafes[n % cafes.length], amount = n % 60 === 5 ? 513 : 100 + (n * 37) % 2400
  const one = await pay(cafe, newBill(amount, n % 10 === 3 ? 'declined' : n % 50 === 8 ? 'slow' : 'ok'))
  paid.push(one)
  if (n % 12 !== 5 || one.state === 'declined') return
  const part = n % 24 === 5 ? amount : Math.ceil(amount / 2)
  assert.equal(await giveBack(cafe, newWish(one.payment, part, 'cold coffee')), true)
  back.push({ payment: one.payment, amount: part })
}
