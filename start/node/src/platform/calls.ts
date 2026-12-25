// Calls another app, a partner, or another component of this app that stands under `uses`.
// The platform gives <NAME>_URL for each one, and a pass that says who we are.
import { existsSync, readFileSync } from 'node:fs'
import { app } from './app.ts'
import { setting } from './settings.ts'
import { trace, traceparent } from './traces.ts'

/** The other side gave no answer that we can use. Asking again later may help. A no is something else: that is an answer. */
export class NoAnswer extends Error {
  called?: string
  code?: number             // what it said instead, such as 503
  constructor(message: string, called?: string, code?: number) { super(message); this.called = called; this.code = code }
  /** It is there, and made a mistake with exactly this call. So it will probably make it again. */
  get mistake(): boolean { return this.code !== undefined && ![502, 503, 504].includes(this.code) }
}

type More = {
  body?: unknown
  key?: string          // with a key the other side does the work once, however often we ask
  within?: number       // milliseconds
  secret?: string       // for a partner, who does not know our passes: setting('BANK_KEY')
}

/** call('payments', 'POST /holds', { body: { amount: 1250 }, key: 'r-17' }) */
export async function call(name: string, what: string, { body, key, within = 2000, secret }: More = {}): Promise<{ status: number; body: any }> {
  const [method, path] = what.split(' ')
  const address = setting(`${name.toUpperCase().replaceAll('-', '_')}_URL`)
  return trace(`${name} ${method}`, 'calls', async () => {
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    const pass = `/run/passes/${name in app.components ? app.name : name}`          // the cluster renews it, so we read it for each call
    if (secret) headers.authorization = `Bearer ${secret}`
    else if (existsSync(pass)) headers.authorization = `Bearer ${readFileSync(pass, 'utf8').trim()}`
    if (key) headers['idempotency-key'] = key
    const from = traceparent()
    if (from) headers.traceparent = from
    let answer: Response, text: string
    try {
      answer = await fetch(address + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(within) })
      text = await answer.text()
    } catch {
      throw new NoAnswer(`${name} gave no answer within ${within} ms.`, name)
    }
    if (answer.status >= 500) throw new NoAnswer(`${name} says ${answer.status}.`, name, answer.status)
    return { status: answer.status, body: text ? JSON.parse(text) : undefined }
  })
}
