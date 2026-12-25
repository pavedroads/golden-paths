// The practice partner: another company, played by a small program. It opens nothing real.
// It takes an ask once. The same ask again, with the same Idempotency-Key, gets the first answer and does nothing new.
import { createServer, type IncomingMessage } from 'node:http'

const { PORT = '8080', LISTEN_ON } = process.env
const done = new Map<string, { id: number; amount: string }>()
let asked = 0

async function read(request: IncomingMessage): Promise<{ amount?: unknown }> {
  let text = ''
  for await (const part of request) if ((text += part).length > 10_000) return {}
  try { return JSON.parse(text) ?? {} } catch { return {} }
}

const server = createServer(async (request, reply) => {
  const say = (code: number, body: unknown) => {
    reply.writeHead(code, { 'content-type': 'application/json' })
    reply.end(JSON.stringify(body))
  }
  const what = `${request.method} ${new URL(request.url ?? '/', 'http://here').pathname}`
  if (what === 'GET /health') return say(200, { health: 'well' })
  if (what === 'GET /seen') return say(200, { asked, done: done.size })
  if (what !== 'POST /asks') return say(404, { message: 'This partner knows POST /asks, GET /seen and GET /health.' })

  asked++
  const key = String(request.headers['idempotency-key'] ?? ''), { amount } = await read(request)
  if (!key) return say(400, { message: 'Send an Idempotency-Key, so that asking twice does the work once.' })
  if (!/^\d+\.\d\d$/.test(String(amount))) return say(422, { message: 'amount: write pounds and pence, such as "20.00".' })
  const before = done.get(key)
  if (before) return say(before.amount === amount ? 200 : 409, before.amount === amount ? before : { message: 'This key was used for another amount.' })
  const answer = { id: done.size + 1, amount: String(amount) }
  done.set(key, answer)
  say(201, answer)
}).listen(Number(PORT), LISTEN_ON, () => console.log(JSON.stringify({ time: new Date().toISOString(), level: 'info', event: 'ready' })))

process.on('SIGTERM', () => {
  server.close(() => process.exit(0))
  setInterval(() => server.closeIdleConnections(), 100)
})
