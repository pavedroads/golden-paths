// Everybody keeps a book of their own: payments, refunds, payouts, the ledger, and outside of us the card processor and the bank.
// This reads all of them at their source, past every app, and says in sentences where two of them tell a different story.
import { docker, SET } from '../src/docker.ts'
import { sql, waitingMessages } from './stores.ts'

type Payment = { payment: string; business: string; amount: number; fee: number | null; state: string }
type Refund = { refund: string; payment: string; business: string; amount: number; state: string }
type Payout = { payout: string; business: string; amount: number; name: string; day: string }
export type Books = { payments: Payment[]; refunds: Refund[]; payouts: Payout[]; ledger: Map<string, Record<string, number>>; partners: Map<string, number>; waiting: string[] }

export async function readBooks(): Promise<Books> {
  const [payments, refunds, payouts, entries, lines, waiting] = await Promise.all([
    sql('payments', 'select payment, business, amount, fee, state from payments'),
    sql('refunds', 'select refund, payment, business, amount, state from refunds'),
    sql('payouts', 'select payout, business, amount, name, payouts.day from payouts join files on file = number where taken_at is not null'),
    sql('ledger', 'select entry, lines from entries'),
    docker('exec', `${SET}-partners`, '/nodejs/bin/node', '-p', "require('node:fs').readFileSync('/tmp/books.jsonl', 'utf8')"),
    waitingMessages()
  ])
  // A line of the partners is called card-processor/payments/staging/pay_…, and `pence` is what moved.
  const partners = lines.split('\n').filter(Boolean).map(line => JSON.parse(line)).filter(line => line.answer).map(({ key, pence = 0 }) => [key.split('/').at(-1), pence] as const)
  return { payments, refunds, payouts, ledger: new Map(entries.map(({ entry, lines }) => [entry, lines])), partners: new Map(partners), waiting }
}

/** Every difference in a sentence. An empty list: the books match, penny by penny and name by name. */
export function differences({ payments, refunds, payouts, ledger, partners, waiting }: Books): string[] {
  const wrong = [...waiting], expected = new Map<string, Record<string, number>>()
  const same = (what: string, ours: number, theirs = 0) => { if (ours !== theirs) wrong.push(`${what}: ${ours} pence with us, ${theirs} with the partner`) }

  for (const { payment, business, amount, fee, state } of payments) {
    if (state === 'asked') wrong.push(`${payment} has no answer yet`)
    same(payment, state === 'taken' ? amount : 0, partners.get(payment))
    if (state === 'taken') expected.set(`payment:${payment}`, { bank: amount, [business]: fee! - amount, fees: -fee! })
  }
  for (const { refund, business, amount, state } of refunds) {
    if (state === 'asked' || state === 'sent') wrong.push(`${refund} is still ${state}`)
    same(refund, state === 'failed' ? 0 : -amount, partners.get(refund))
    expected.set(`refund:${refund}`, { bank: -amount, [business]: amount })
    if (state === 'failed') expected.set(`refund-failed:${refund}`, { bank: amount, [business]: -amount })
  }
  for (const { payout, business, amount } of payouts) expected.set(`payout:${payout}`, { bank: -amount, [business]: amount })
  for (const name of new Set(payouts.map(one => one.name))) same(name, -sum(payouts.filter(one => one.name === name)), partners.get(name))

  const known = new Set([...payments.map(one => one.payment), ...refunds.map(one => one.refund), ...payouts.map(one => one.name)])
  for (const [name, pence] of partners) if (pence !== 0 && !known.has(name)) wrong.push(`${name}: ${pence} pence moved, and we don't know it`)
  for (const [entry, lines] of expected) if (textOf(ledger.get(entry)) !== textOf(lines)) wrong.push(`${entry}: the ledger has ${textOf(ledger.get(entry))} and should have ${textOf(lines)}`)
  for (const entry of ledger.keys()) if (!expected.has(entry)) wrong.push(`${entry}: only the ledger knows it`)
  for (const twice of repeated(payouts.map(({ business, day }) => `${business} on ${day}`))) wrong.push(`${twice} was paid twice`)
  return wrong
}

/** What lies at the bank for our customers when everybody is right, in pence. */
export const atTheBank = ({ payments, refunds, payouts }: Books): number =>
  sum(payments.filter(one => one.state === 'taken')) - sum(refunds.filter(one => one.state === 'done')) - sum(payouts)

export const sum = (things: { amount: number }[]): number => things.reduce((all, { amount }) => all + amount, 0)
const textOf = (lines?: Record<string, number>) => lines ? JSON.stringify(Object.entries(lines).filter(([, pence]) => pence !== 0).sort()) : 'nothing'
const repeated = (names: string[]) => names.filter((name, place) => names.indexOf(name) !== place)
