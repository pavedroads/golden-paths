// A day in the life of Corner Café, with all five apps, their databases and the partners. Nothing in here is played but the partners and the cluster.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { Cafe, newBill, newWish } from '../../shoppers/src/cafe.ts'
import { Calls } from '../../shoppers/src/calls.ts'
import { partsOf, readApps } from '../src/apps.ts'
import { docker, SET } from '../src/docker.ts'
import { down, up, type Place } from '../src/run.ts'
import { linesOf } from './stores.ts'
import { atTheBank, sum } from './books.ts'
import { morning, pounds, untilQuiet } from './morning.ts'
import { agent, giveBack, pay, type Paid } from './people.ts'

let place: Place, home: string, cafe: Cafe
const calls = new Calls(), paid: Paid[] = [], cards: string[] = []
const feeOf = (amount: number) => Math.floor(amount * 14 / 1000) + 5

before(async () => {
  place = await up()
  home = place.addressOf('merchant-app')
}, { timeout: 180_000 })
after(down)

test('Corner Café signs up, and a business that nobody knows does not', async () => {
  cafe = await Cafe.signUp(calls, home, 'Corner Café (invented)', 'INV-00001')
  assert.match(cafe.business, /^biz_[a-z0-9]{16}$/)
  await assert.rejects(Cafe.signUp(calls, home, 'Nobody (invented)', 'INV-00009'), /Nobody knows a business with this number/)
})

test('Ten customers pay: seven at once, one with a slow card, and two cards are declined', async () => {
  const bills = [1250, 420, 650, 1999, 613, 340, 1].map(amount => newBill(amount)).concat(newBill(890, 'slow'), newBill(700, 'declined'), newBill(2500, 'declined'))
  cards.push(...bills.map(bill => bill.card))
  paid.push(...await Promise.all(bills.map(bill => pay(cafe, bill))))
  assert.deepEqual(paid.map(one => one.state), [...Array(8).fill('taken'), 'declined', 'declined'])
})

test('The browser of a customer may read what payments says to the till of our own shop, and to no other page', async () => {
  const from = (origin: string) => fetch(cafe.payAt, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } }).then(answer => answer.headers.get('access-control-allow-origin'))
  assert.deepEqual([await from(home), await from('http://another-shop.example')], [home, null])
})

test('It gives money back: a part, all of it, too much, and once the bank of the customer says no', async () => {
  const [breakfast, coffee, , , cake] = paid
  assert.equal(await giveBack(cafe, newWish(breakfast.payment, 500, 'cold coffee')), true)
  const twice = newWish(coffee.payment, coffee.amount)
  assert.deepEqual([await giveBack(cafe, twice), await giveBack(cafe, twice)], [true, true])          // somebody impatient presses again
  assert.equal(await giveBack(cafe, newWish(cake.payment, cake.amount)), true)
  assert.equal(await giveBack(cafe, newWish(breakfast.payment, 751)), 'Only £7.50 of this payment is left to give back.')
  assert.equal(await giveBack(cafe, newWish(paid[8].payment, 700)), 'This payment did not go through, so there is nothing to give back.')

  const { refunds } = await untilQuiet(30)
  assert.deepEqual(refunds.map(({ amount, state }) => `${amount} ${state}`).sort(), ['420 done', '500 done', '613 failed'])
})

test('In the night it is paid out, to the penny, and the morning check says that all is well', { timeout: 60_000 }, async () => {
  const taken = paid.filter(one => one.state === 'taken'), owed = sum(taken) - taken.reduce((all, { amount }) => all + Math.min(amount, feeOf(amount)), 0) - 500 - 420
  // By the night SeaweedFS has long taken places on the disk for its own notes. In a short test somebody has to do it.
  await docker('exec', `${SET}-files`, 'wget', '-q', '-O-', 'http://127.0.0.1:9333/vol/grow?collection=notes&count=4')
  assert.equal((await morning('payouts', 'payout-file')).code, 0)
  const check = await morning('ledger', 'daily-check'), books = await untilQuiet(10)

  assert.deepEqual(books.payouts.map(({ business, amount }) => ({ business, amount })), [{ business: cafe.business, amount: owed }])
  assert.equal(check.code, 0)
  const fees = sum(taken) - 920 - owed          // the bank keeps what is ours
  assert.equal(atTheBank(books), fees)
  assert.ok(check.said.some(line => line.startsWith(`Every entry adds up to nought, and the bank has exactly what our book says: ${pounds(fees)} on `)), check.said.join('\n'))
})

test('The café, its agent and Settlement all see the same payout', async () => {
  const [{ amount, payout }] = (await untilQuiet(10)).payouts
  const money = (await cafe.look('/money'))!.text
  assert.match(money, new RegExp(pounds(amount).replace('.', '\\.')))
  assert.match(money, /£0\.00/)          // nothing is on its way any more
  const { payouts } = await agent(place.addressOf('assistant-merchant-app'), cafe, 'list_payouts')
  assert.deepEqual(payouts.map((one: { payout: string; pence: number }) => [one.payout, one.pence]), [[payout, amount]])
  const desk = await fetch(place.addressOf('desk-payouts.staff')).then(answer => answer.text())
  assert.match(desk, new RegExp(payout))
  assert.match(desk, /Chloe Dubois/)
})

test('The same night twice pays nobody twice', { timeout: 60_000 }, async () => {
  const before = await untilQuiet(10)
  assert.equal((await morning('payouts', 'payout-file')).code, 0)
  assert.deepEqual((await untilQuiet(10)).payouts, before.payouts)
})

test('A stranger reads nothing, and the no says what happened and where to read on', async () => {
  const no = await fetch(`${place.addressOf('payments')}/payments?business=${cafe.business}`), body = await no.json()
  assert.equal(no.status, 403)
  assert.match(body.message, /^This call came without a pass, so payments does not know who wants to "read"/)
  assert.match(body.page, /^https:/)
  assert.equal((await fetch(`${place.addressOf('refunds')}/refunds`, { method: 'POST' })).status, 200, 'refunds has no public address, so the door itself answers')
})

test('No line of any app holds a name, an address, a card, a key or what somebody typed', async () => {
  const secret = [cafe.name, 'Corner Caf', 'Example Street', 'INV-0000', 'cold coffee', cafe.key, ...cards]
  for (const { full } of partsOf(readApps()).filter(({ component }) => component.type !== 'job')) {
    const lines = (await linesOf(full)).join('\n')
    assert.ok(lines.includes('"event":"ready"'), `${full} said nothing`)
    assert.deepEqual(secret.filter(word => lines.includes(word)), [], full)
  }
})
