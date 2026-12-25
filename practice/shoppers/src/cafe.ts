// A café, as the browser of its owner sees it: the pages of merchant-app, their forms, and a cookie. And its customers, whose browser pays at payments.
import { randomBytes, randomUUID } from 'node:crypto'
import type { Answer, Calls } from './calls.ts'

/** What a customer sends. The key stays the same when the same payment is sent once more. */
export type Bill = { amount: number; card: string; key: string }
/** What the form on the page of a payment sends. `pressed` is its hidden key. */
export type Wish = { payment: string; amount: number; reason: string; pressed: string }

export const newBill = (amount: number, card: 'ok' | 'declined' | 'slow' = 'ok'): Bill => ({ amount, card: `tok_${card}_${randomBytes(8).toString('hex')}`, key: randomUUID() })
export const newWish = (payment: string, amount: number, reason = ''): Wish => ({ payment, amount, reason, pressed: randomUUID() })

export class Cafe {
  readonly name: string
  /** Its number, biz_… */
  readonly business: string
  /** The last part of its link. Its agent shows the same key. */
  readonly key: string
  /** Where the browser of a customer pays. The till says it, so nobody types this address. */
  readonly payAt: string
  readonly #calls: Calls
  readonly #home: string

  private constructor(calls: Calls, home: string, name: string, key: string, business: string, payAt: string) {
    this.#calls = calls
    this.#home = home
    this.name = name
    this.key = key
    this.business = business
    this.payAt = payAt
  }

  /** Signs an invented business up, through the form on the page, and opens its till. */
  static async signUp(calls: Calls, home: string, name: string, number = `INV-${String(Math.floor(Math.random() * 10_000)).padStart(4, '0')}1`): Promise<Cafe> {
    const form = await calls.send('GET', `${home}/sign-up`), key = /name="key" value="([^"]+)"/.exec(form?.text ?? '')?.[1]
    if (!key) throw new Error(`${home}/sign-up shows no form: ${form ? `it answered ${form.status}` : 'nobody answered'}.`)
    const welcome = await calls.send('POST', `${home}/sign-up`, { origin: home, 'content-type': FORM }, formOf({ key, name, address: '7 Example Street, Sampletown', 'company-number': number }))
    if (welcome?.status !== 201) throw new Error(`${name} could not sign up: ${welcome ? saidIn(welcome) : 'nobody answered'}`)
    const till = await calls.send('GET', `${home}/till/card?amount=1`, { cookie: `key=${key}` })
    const [, payAt] = /data-pay-at="([^"]+)"/.exec(till?.text ?? '') ?? [], [, business] = /data-business="([^"]+)"/.exec(till?.text ?? '') ?? []
    if (!payAt || !business) throw new Error(`The till of ${name} does not open.`)
    return new Cafe(calls, home, name, key, business, payAt)
  }

  /** A customer pays in their own browser, so the card goes to payments and never to merchant-app. */
  pay({ amount, card, key }: Bill): Promise<Answer | undefined> {
    return this.#calls.send('POST', this.payAt, { origin: this.#home, 'content-type': 'application/json', 'idempotency-key': key }, JSON.stringify({ business: this.business, amount, currency: 'GBP', card }))
  }

  /** The owner opens a page, such as /money. */
  look(path: string): Promise<Answer | undefined> {
    return this.#calls.send('GET', this.#home + path, { cookie: `key=${this.key}` })
  }

  /** The owner presses "Give money back". 303: it is under way. */
  giveBack({ payment, amount, reason, pressed }: Wish): Promise<Answer | undefined> {
    return this.#calls.send('POST', `${this.#home}/refunds`, { origin: this.#home, cookie: `key=${this.key}`, 'content-type': FORM },
      formOf({ payment, amount: (amount / 100).toFixed(2), reason, 'idempotency-key': pressed }))
  }
}

const FORM = 'application/x-www-form-urlencoded'
const formOf = (fields: Record<string, string>) => new URLSearchParams(fields).toString()

/** The sentence that a page shows when it says no. */
export const saidIn = ({ status, text }: Answer): string => (/class="(?:trouble|say bad)[^>]*>([^<]+)/.exec(text)?.[1] ?? `the page answered ${status}`).trim()
