// The public door: it reads the address that somebody typed and hands the call on. It repeats nothing and changes nothing but one header.
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http'

export type Door = { host: string; path: string; to: string; staff?: true }

/** The door in the clusters gives up after this time too. */
const PATIENCE = 15_000
/** For the pages of our own people the door asks for the company sign-in, and says who is there. Here it is always the same invented person. */
const PERSON = 'x-pavedroads-person', CHLOE = 'chloe-dubois'

export function openDoor(doors: Door[], everybody: string[]) {
  return createServer(async (asked, reply) => {
    const host = asked.headers.host?.replace(/:\d+$/, ''), path = asked.url!.split('?')[0]
    const door = doors.find(one => one.host === host && (one.path === '/' || one.path === path))
    if (door) return handOn(asked, reply, door)
    const waiting = (await Promise.all(everybody.map(async one => await isReady(one) ? [] : [one]))).flat()
    reply.writeHead(waiting.length ? 503 : 200, { 'content-type': 'application/json' }).end(JSON.stringify({ waiting, addresses: doors.map(one => one.host + one.path) }))
  })
}

function handOn(asked: IncomingMessage, reply: ServerResponse, { to, staff }: Door): void {
  const [hostname, port] = to.split(':'), { [PERSON]: _, ...headers } = asked.headers
  const call = request({ hostname, port, method: asked.method, path: asked.url, headers: { ...headers, ...(staff ? { [PERSON]: CHLOE } : {}) }, timeout: PATIENCE }, answer => {
    reply.writeHead(answer.statusCode!, answer.headers)
    answer.pipe(reply)
    answer.on('error', () => reply.destroy())
  })
  call.on('timeout', () => call.destroy())
  call.on('error', () => reply.headersSent ? reply.destroy() : reply.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ message: 'Nobody answers behind this address right now.' })))
  asked.on('error', () => call.destroy())
  asked.pipe(call)
}

const isReady = (name: string) => fetch(`http://${name}:8080/ready`, { signal: AbortSignal.timeout(2000) }).then(answer => answer.ok, () => false)
