// The day in the cafés: somebody pays about every second, the owner looks at the money now and then, and sometimes a coffee was cold.
import { setTimeout as wait } from 'node:timers/promises'
import type { Cafe } from './cafe.ts'
import { newBill, newWish } from './cafe.ts'

export type Rules = {
  /** Payments in a second. */
  rate: number
  /** Milliseconds until the last customer. */
  time: number
  /** Of those who give money back, how many press the button once more: 0.2 is every fifth. */
  pressAgain: number
}

/** One of thirty payments goes back. */
const PAYMENTS_FOR_A_REFUND = 30
const PAGES = ['/money', '/payments', '/payments/']

/** Ends after the time, or when somebody stops it. Whatever is under way then still ends well. */
export async function play(cafes: Cafe[], { rate, time, pressAgain }: Rules, stopped: AbortSignal): Promise<{ payments: number; refunds: number }> {
  const end = Date.now() + time, under = new Set<Promise<void>>(), done = { payments: 0, refunds: 0 }
  let refundsUntilPress = pressAgain > 0 ? 1 / pressAgain : Infinity
  for (let n = 1; Date.now() < end && !stopped.aborted; n++) {
    const customer = visit(cafes[n % cafes.length], n).finally(() => under.delete(customer))
    under.add(customer)
    await wait(1000 / rate, undefined, { signal: stopped }).catch(() => {})
  }
  await Promise.all(under)
  return done

  async function visit(cafe: Cafe, n: number): Promise<void> {
    const amount = priceOf(n)
    const answer = await cafe.pay(newBill(amount, n % 12 === 0 ? 'declined' : n % 20 === 0 ? 'slow' : 'ok'))
    done.payments++
    const { payment, state } = answer && answer.status < 300 ? JSON.parse(answer.text) : {}
    const page = PAGES[n % PAGES.length]
    await cafe.look(page === '/payments/' && payment ? page + payment : page.replace(/\/$/, ''))
    if (n % PAYMENTS_FOR_A_REFUND === 7 && state === 'taken') await giveBack(cafe, payment, amount)
  }

  async function giveBack(cafe: Cafe, payment: string, amount: number): Promise<void> {
    const wish = newWish(payment, amount, 'cold coffee')
    const answer = await cafe.giveBack(wish)
    done.refunds++
    if (!answer || answer.status >= 500 || --refundsUntilPress > 0) return
    refundsUntilPress += 1 / pressAgain
    await wait(1000)          // somebody impatient, after the first answer: the same form with the same key
    await cafe.giveBack(wish)
  }
}

/** From £2.10 to £17.90. Every seventh refund ends in 13 pence, and the bank of that card says no to it. */
const priceOf = (n: number): number => n % (PAYMENTS_FOR_A_REFUND * 7) === 7 ? 613 : 210 + (n * 370) % 1580
