// The practice app. It answers with its version and remembers every call, so a release can be watched from outside.
// It behaves badly when a setting says so. That is how we see a bad release go back by itself:
//   FAIL: 4      4 of 100 calls get an error          SLOW: 800    each answer waits 800 ms
//   HANG: yes    calls are taken and never answered   ILL: yes     /health says no
//   JOB: bad     the job ends with an error           JOB: slow    the job never ends
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'

const { VERSION = 'v0', FAIL = '0', SLOW = '0', HANG = 'no', ILL = 'no', JOB = 'good', PORT = '8080', LISTEN_ON } = process.env
const seen = new Map<string, number>()      // the number of a call, and how often it came
let turn = 0

const wait = (ms: number) => new Promise(done => setTimeout(done, ms))
const print = (event: string, more: object = {}) => console.log(JSON.stringify({ time: new Date().toISOString(), level: 'info', event, version: VERSION, ...more }))

async function answer(request: IncomingMessage, reply: ServerResponse): Promise<void> {
  const say = (code: number, body: unknown) => {
    reply.writeHead(code, { 'content-type': 'application/json' })
    reply.end(JSON.stringify(body))
  }
  const path = new URL(request.url ?? '/', 'http://here').pathname
  if (path === '/health') return ILL === 'yes' ? say(503, { health: 'ill' }) : say(200, { health: 'well' })
  if (path === '/seen') return say(200, { version: VERSION, calls: seen.size, twice: [...seen.values()].filter(times => times > 1).length })
  const number = path.split('/').pop() ?? ''
  seen.set(number, (seen.get(number) ?? 0) + 1)
  if (HANG === 'yes') return
  await wait(Number(SLOW))
  if (++turn % 100 < Number(FAIL)) return say(500, { message: 'This call failed on purpose.' })
  say(200, { version: VERSION })
}

const component = process.argv[2] ?? 'api'
if (component === 'job') {
  print('started')
  if (JOB === 'slow') await wait(2 ** 31 - 1)
  await wait(3000)
  print('ended', { well: JOB === 'good' })
  process.exitCode = JOB === 'good' ? 0 : 1
} else {
  // On a laptop `pave app run` says 127.0.0.1 here, so nobody else in a café reaches it. In a cluster the wall around the app does that.
  const server = createServer(answer).listen(Number(PORT), LISTEN_ON, () => print('ready', { component }))
  // The proxies close a quiet connection after an hour. If we did it first, a call could arrive at a closing one and be lost.
  server.keepAliveTimeout = 65 * 60_000
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0))
    // A connection that a caller keeps open goes as soon as its last answer is out.
    setInterval(() => server.closeIdleConnections(), 100)
  })
}
