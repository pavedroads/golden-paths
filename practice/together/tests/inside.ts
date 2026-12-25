// Calls an app from inside the network, as another app does: with the pass of that one.
import { must, SET } from '../src/docker.ts'

/** `as` is who calls, such as payouts-api. `passFor` shows the pass that this one has for another app. */
export type Call = { as?: string; passFor?: string; key?: string; body?: unknown; port?: number }
export type Answer = { status: number; body: any }

/** ask('ledger', 'GET /balances', { as: 'payouts-payout-file' }) */
export async function ask(app: string, what: string, { as, passFor = app, key, body, port = 8080 }: Call = {}): Promise<Answer> {
  const [method, path] = what.split(' '), headers = { 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}) }
  const said = await must('docker', ['exec', '--interactive', `${SET}-cluster`, '/nodejs/bin/node', '--input-type=module', '-'], { input: `
    import { readFileSync } from 'node:fs'
    const { as, passFor, url, headers, ...call } = ${JSON.stringify({ as, passFor, url: `http://${app}-api:${port}${path}`, method, headers, body: body && JSON.stringify(body) })}
    if (as) headers.authorization = 'Bearer ' + readFileSync('/run/passes/' + as + '/' + passFor, 'utf8')
    const answer = await fetch(url, { ...call, headers })
    console.log(JSON.stringify({ status: answer.status, body: await answer.json() }))` })
  return JSON.parse(said)
}
