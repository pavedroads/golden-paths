// The practice caller. It calls the practice app all day, as our staff would, and counts what comes back.
// Each call has a number of its own and is sent once, so the other side can tell when one came twice.
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

const { PRACTICE_APP_URL = '', CALLS_A_MINUTE = '60', PORT = '8080', LISTEN_ON } = process.env
const answers: Record<string, number> = {}

async function call(): Promise<string> {
  let answer: string
  try {
    const reply = await fetch(`${PRACTICE_APP_URL}/call/${randomUUID()}`, { signal: AbortSignal.timeout(20_000) })
    answer = reply.ok ? (await reply.json() as { version: string }).version : `error ${reply.status}`
  } catch (error) {
    answer = `no answer: ${((error as Error).cause as { code?: string } | undefined)?.code ?? (error as Error).name}`
  }
  answers[answer] = (answers[answer] ?? 0) + 1
  return answer
}

/** Many calls at once, 20 beside each other, for a test that can't wait. */
async function burst(times: number): Promise<Record<string, number>> {
  const got: Record<string, number> = {}
  const one = async () => { while (times-- > 0) { const answer = await call(); got[answer] = (got[answer] ?? 0) + 1 } }
  await Promise.all(Array.from({ length: 20 }, one))
  return got
}

const server = createServer(async (request, reply) => {
  const url = new URL(request.url ?? '/', 'http://here')
  const body = url.pathname === '/health' ? { health: 'well' }
    : url.pathname === '/ask' ? await burst(Math.min(Number(url.searchParams.get('times') ?? 100), 10_000))
    : { answers }
  reply.writeHead(200, { 'content-type': 'application/json' })
  reply.end(JSON.stringify(body))
}).listen(Number(PORT), LISTEN_ON, () => console.log(JSON.stringify({ time: new Date().toISOString(), level: 'info', event: 'ready', calls: PRACTICE_APP_URL, aMinute: Number(CALLS_A_MINUTE) })))

if (PRACTICE_APP_URL && Number(CALLS_A_MINUTE) > 0) setInterval(call, 60_000 / Number(CALLS_A_MINUTE))

process.on('SIGTERM', () => {
  server.close(() => process.exit(0))
  setInterval(() => server.closeIdleConnections(), 100)
})
