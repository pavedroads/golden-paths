// Calls another app or a partner. The platform gives <NAME>_URL for each one under `calls` in app.yaml, and a pass that says who we are.
import { existsSync, readFileSync } from 'node:fs'
import { setting } from './settings.ts'
import { trace, traceparent } from './traces.ts'

type More = { body?: unknown; key?: string; within?: number }

/**
 * call('payments', 'POST /holds', { body: { amount: 1250 }, key: 'r-17' })
 * With a key the other side does the work once, so you can ask again when no answer came. `within` is in milliseconds.
 */
export async function call(name: string, what: string, { body, key, within = 2000 }: More = {}): Promise<{ status: number; body: any }> {
  const [method, path] = what.split(' ')
  const address = setting(`${name.toUpperCase().replaceAll('-', '_')}_URL`)
  return trace(`${name} ${method}`, 'calls', async () => {
    const headers: Record<string, string> = { 'content-type': 'application/json' }
    const pass = `/run/passes/${name}`                          // renewed by the cluster, so it is read for each call
    if (existsSync(pass)) headers.authorization = `Bearer ${readFileSync(pass, 'utf8').trim()}`
    if (key) headers['idempotency-key'] = key
    const from = traceparent()
    if (from) headers.traceparent = from
    const answer = await fetch(address + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(within) })
    if (answer.status >= 500) throw new Error(`${name} answered ${answer.status}`)
    const text = await answer.text()
    return { status: answer.status, body: text ? JSON.parse(text) : undefined }
  })
}
