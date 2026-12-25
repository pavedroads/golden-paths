// The apps keep their word to each other: what they answer, with which number they say no, and who may ask for what.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { down, up } from '../src/run.ts'
import { ask, type Answer, type Call } from './inside.ts'

const some = (kind: string) => `${kind}_${randomBytes(8).toString('hex')}`
const business = some('biz'), key = randomUUID(), refundKey = randomUUID(), TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/
const bill = { business, amount: 1250, currency: 'GBP', card: 'tok_ok_abcdefgh12345678' }
let payment: string, refund: string

before(() => up().then(() => {}), { timeout: 180_000 })
after(down)

test('A payment: the same key gives the same answer, and those who may read see it in the agreed words', async () => {
  const first = await ask('payments', 'POST /payments', { key, body: bill })
  payment = first.body.payment
  assert.match(payment, /^pay_[a-z0-9]{16}$/)
  assert.deepEqual(first, { status: 201, body: { payment, state: 'taken' } })
  assert.deepEqual(await ask('payments', 'POST /payments', { key, body: bill }), { status: 200, body: first.body })

  const { status, body: { at, charge, ...read } } = await ask('payments', `GET /payments/${payment}`, { as: 'refunds-api' })
  assert.deepEqual([status, read], [200, { payment, business, amount: 1250, currency: 'GBP', state: 'taken', givenBack: 0 }])
  assert.match(at, TIME)
  assert.match(charge, /^ch_/)          // refunds can't give the money back without it
  for (const as of ['merchant-app-web', 'merchant-app-assistant']) assert.equal((await ask('payments', `GET /payments?business=${business}`, { as })).body.payments.length, 1)
})

test('A declined card is an answer too, with a sentence', async () => {
  const { status, body: { payment, ...said } } = await ask('payments', 'POST /payments', { key: randomUUID(), body: { ...bill, card: 'tok_declined_1' } })
  assert.deepEqual([status, said], [201, { state: 'declined', message: 'The bank of this card said no.' }])
})

test('The ledger owes the business the payment without our fee, and tells it to payouts', async () => {
  const owed = await until(() => ask('ledger', `GET /balances/${business}`, { as: 'payouts-payout-file' }), ({ status, body }) => status === 200 && body.owed !== 0)
  assert.equal(owed.body.owed, 1250 - 22)
  const { balances } = (await ask('ledger', 'GET /balances', { as: 'payouts-payout-file' })).body
  assert.deepEqual(balances.find((one: any) => one.business === business), { business, owed: 1228, currency: 'GBP' })
})

test('A refund: first asked, a moment later done, and the same key gives the same answer', async () => {
  const wish = { key: refundKey, body: { payment, amount: 500, reason: 'cold coffee' }, as: 'merchant-app-web' }, first = await ask('refunds', 'POST /refunds', wish)
  refund = first.body.refund
  assert.match(refund, /^ref_[a-z0-9]{16}$/)
  assert.deepEqual(first, { status: 202, body: { refund, state: 'asked' } })
  assert.deepEqual(await ask('refunds', 'POST /refunds', wish), { status: 200, body: first.body })
  assert.equal((await until(() => ask('refunds', `GET /refunds/${refund}`, { as: 'merchant-app-web' }), ({ body }) => body.state === 'done')).body.amount, 500)
  assert.equal((await ask('refunds', `GET /refunds?business=${business}`, { as: 'merchant-app-assistant' })).body.refunds.length, 1)
  // Of 1228 we owe 500 less, as soon as the ledger has heard of it.
  assert.deepEqual(await until(() => ask('payouts', `GET /payouts?business=${business}`, { as: 'merchant-app-web' }), ({ body }) => body.owed !== 1228), { status: 200, body: { payouts: [], owed: 728 } })
})

test('Each no has the right number, and says what happened and where to read on', async () => {
  const wish = { payment, amount: 500, reason: 'cold coffee' }, as = 'merchant-app-web', reply = { reference: refund, state: 'paid' }
  const off = { entry: `payment:${some('pay')}`, at: '2026-12-25T03:10:00Z', lines: [{ account: 'bank', amount: 101 }, { account: business, amount: -99 }, { account: 'fees', amount: -1 }] }
  const cases: [string, number, string, string, Call][] = [
    ['a payment without a key', 400, 'payments', 'POST /payments', { body: bill }],
    ['another bill with the same key', 409, 'payments', 'POST /payments', { key, body: { ...bill, amount: 1 } }],
    ['a payment of nothing', 422, 'payments', 'POST /payments', { key: randomUUID(), body: { ...bill, amount: 0 } }],
    ['a payment above £10,000.00', 422, 'payments', 'POST /payments', { key: randomUUID(), body: { ...bill, amount: 1_000_001 } }],
    ['half a penny', 422, 'payments', 'POST /payments', { key: randomUUID(), body: { ...bill, amount: 12.5 } }],
    ['a card number, and no name for a card', 422, 'payments', 'POST /payments', { key: randomUUID(), body: { ...bill, card: '1234 5678 9012 3456' } }],
    ['everybody reads payments', 403, 'payments', `GET /payments?business=${business}`, {}],
    ['another refund with the same key', 409, 'refunds', 'POST /refunds', { as, key: refundKey, body: { ...wish, amount: 501 } }],
    ['more than is left of the payment', 422, 'refunds', 'POST /refunds', { as, key: randomUUID(), body: { ...wish, amount: 751 } }],
    ['a payment that nobody knows', 404, 'refunds', 'POST /refunds', { as, key: randomUUID(), body: { ...wish, payment: some('pay') } }],
    ['a refund without a pass', 403, 'refunds', 'POST /refunds', { key: randomUUID(), body: wish }],
    ['a reply of the partner without its signature', 401, 'refunds', 'POST /callbacks/card-processor', { port: 8082, body: reply }],
    ['a reply of the partner at the port of the apps', 404, 'refunds', 'POST /callbacks/card-processor', { body: reply }],
    ['an app at the port of the partner', 404, 'refunds', `GET /refunds/${refund}`, { as, port: 8082 }],
    ['lines that do not add up', 422, 'ledger', 'POST /entries', { as: 'payments-recorder', key: randomUUID(), body: off }],
    ['payments reads what we owe', 403, 'ledger', 'GET /balances', { as: 'payments-recorder' }],
    ['refunds reads what we owe', 403, 'ledger', 'GET /balances', { as: 'refunds-sender' }],
    ['a pass that is good for another app', 401, 'ledger', 'GET /balances', { as: 'refunds-api', passFor: 'payments' }],
    ['payouts without a pass', 403, 'payouts', `GET /payouts?business=${business}`, {}]
  ]
  for (const [why, number, app, what, call] of cases) {
    const { status, body } = await ask(app, what, call)
    assert.equal(status, number, `${why}: ${JSON.stringify(body)}`)
    assert.deepEqual(Object.keys(body).sort(), ['message', 'page'], why)
    assert.match(body.page, /^https:\/\//, why)
  }
})

async function until(look: () => Promise<Answer>, isThere: (answer: Answer) => boolean): Promise<Answer> {
  for (const end = Date.now() + 15_000; ; await wait(250)) {
    const answer = await look()
    if (isThere(answer) || Date.now() > end) return answer
  }
}
