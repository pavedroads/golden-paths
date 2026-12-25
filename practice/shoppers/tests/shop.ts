// A small merchant-app and a small payments on this computer, with just enough of their pages for a customer. They write down who came.
import { randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'

export type Seen = { method: string; path: string; key?: string; body: string }

export async function openShop(t: { after: (work: () => void) => void }, { down = '' } = {}) {
  const seen: Seen[] = [], number = (kind: string) => `${kind}_${randomBytes(8).toString('hex')}`
  const read = async (call: IncomingMessage) => { let all = ''; for await (const part of call) all += part; return all }
  const server = createServer(async (call, reply) => {
    const body = await read(call), path = call.url!.split('?')[0], form = new URLSearchParams(body)
    seen.push({ method: call.method!, path, key: (call.headers['idempotency-key'] ?? form.get('idempotency-key') ?? undefined) as string | undefined, body })
    const page = (status: number, text: string, more = {}) => reply.writeHead(status, { 'content-type': 'text/html', ...more }).end(text)
    if (path === down && call.method === 'POST') return reply.writeHead(503).end()
    if (path === '/payments' && call.method === 'POST') {
      return reply.writeHead(201).end(JSON.stringify({ payment: number('pay'), state: body.includes('tok_declined_') ? 'declined' : 'taken' }))
    }
    if (path === '/sign-up') return call.method === 'GET' ? page(200, `<input type="hidden" name="key" value="${randomBytes(32).toString('base64url')}">`) : page(201, 'Welcome')
    if (path === '/till/card') return page(200, `<form data-pay-at="http://${call.headers.host}/payments" data-business="${number('biz')}">`)
    if (path === '/refunds') return page(303, '', { location: '/payments' })
    return page(200, 'a page')
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  t.after(() => { server.close(); server.closeAllConnections() })
  return { seen, home: `http://127.0.0.1:${(server.address() as AddressInfo).port}` }
}
