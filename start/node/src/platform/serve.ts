// Answers calls over HTTP: finds the route, asks who calls, prints one line for each call, and stops without losing one.
import { once } from 'node:events'
import { createServer, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { NoAnswer } from './calls.ts'
import { mayDo, openByMistake, Refused, whoCalls, type AgentOf, type Who } from './callers.ts'
import { databaseAnswers } from './database.ts'
import { print, printError } from './lines.ts'
import { beforeStop, stop } from './stop.ts'
import { trace } from './traces.ts'

export type Call = Who & {
  what: string                       // method and address, as they came: POST /refunds?day=1
  path: Record<string, string>       // the route /refunds/:id gives path.id
  query: URLSearchParams
  body: any                          // what came as JSON, or as the form of a page
  raw: Buffer                        // the same, letter for letter
  headers: IncomingHttpHeaders
}
export type Answer = {
  status?: number
  body?: unknown                     // goes out as JSON
  page?: string                      // or a page
  headers?: Record<string, string>
}
export type Route = {
  action: string                     // the word that a caller needs under `openTo` in app.yaml, or `anybody`
  answer: (call: Call) => Answer | Promise<Answer>
}
type Door = { port: number; who: (request: IncomingMessage, agentOf?: AgentOf) => Promise<Who>; agentOf?: AgentOf; isWell?: () => boolean }

/** Where other apps, people and agents come in. For agents: serve(routes, { ...FRONT, agentOf: key => … }), and the route finds in `agent` who it is. */
export const FRONT: Door = { port: Number(process.env.PORT ?? 8080), who: (request, agentOf) => whoCalls(request.headers, agentOf) }

/** Where partners answer, at /callbacks/<partner>. The address proves nothing: look at the signature in your route. */
export const PARTNERS: Door = { port: Number(process.env.CALLBACK_PORT ?? 8082), who: async request => ({ caller: `partner/${request.url!.split(/[/?]/)[2]}` }) }

// A page of ours loads only what we serve ourselves.
const PAGE = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; style-src 'self'; img-src 'self'; script-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
}

/** serve({ 'GET /refunds/:id': { action: 'read', answer: ({ path }) => ({ body: … }) } }) */
export async function serve(routes: Record<string, Route>, { port, who, agentOf, isWell = () => true }: Door = FRONT): Promise<void> {
  const mistake = openByMistake(agentOf)
  if (mistake) {
    print(mistake, { level: 'error' })
    await stop(1)
  }
  const known = Object.entries(routes).map(([name, route]) => {
    const [method, pathname] = name.split(' ')
    return { ...route, name, method, pattern: new URLPattern({ pathname }) }
  })

  const server = createServer(async (request, reply) => {
    const start = Date.now()
    const url = URL.parse(request.url ?? '/', 'http://here') ?? new URL('http://here/')
    if (url.pathname === '/health') return send(reply, isWell() ? { body: { health: 'well' } } : { status: 503, body: { health: 'ill' } })
    if (url.pathname === '/ready') return send(reply, await databaseAnswers() ? { body: { ready: true } } : { status: 503, body: { ready: false } })
    const route = known.find(one => one.method === request.method && one.pattern.test(url))
    await trace(route?.name ?? 'nothing here', 'answers', async () => {
      let caller = 'nobody', status: number
      try {
        if (!route) throw new Refused(404, 'There is nothing at this address.')
        const whose = await who(request, agentOf)
        caller = whose.caller
        if (route.action !== 'anybody') mayDo(caller, route.action)
        const path = decode(route.pattern.exec(url)!.pathname.groups), raw = await read(request)
        status = send(reply, await route.answer({ ...whose, what: `${request.method} ${request.url}`, path, query: url.searchParams, body: parse(raw, request.headers), raw, headers: request.headers }))
      } catch (error) {
        const { status: number, message, page } = error instanceof Refused ? error : await sorry(error)
        status = send(reply, { status: number, body: { message, page } })
      }
      // With 401 nobody has shown who they are, whatever name the address says.
      print('call', { method: request.method, route: route?.name, status, ms: Date.now() - start, caller: status === 401 ? 'nobody' : caller })
    }, request.headers.traceparent as string | undefined)
  })

  // The proxies in front close a quiet connection after an hour. If we did it first, a call could arrive at a closing one and be lost.
  server.keepAliveTimeout = 65 * 60_000
  // On a laptop pave says 127.0.0.1 here, so nobody else in a café reaches the app. In a cluster the wall around the app does that.
  server.listen(Number(port), process.env.LISTEN_ON)
  await once(server, 'listening')
  beforeStop(async () => {
    const quiet = setInterval(() => server.closeIdleConnections(), 100)
    const late = setTimeout(() => server.closeAllConnections(), 15_000)          // somebody who sent half a call does not hold us up
    await new Promise(closed => server.close(closed))        // every call that is under way still gets its answer
    clearInterval(quiet)
    clearTimeout(late)
  })
  print('ready', { port: (server.address() as AddressInfo).port })
}

/** Throws before anything went out when the answer can't be written, such as a header with a letter that HTTP does not know. */
function send(reply: ServerResponse, { status = 200, body, page, headers }: Answer): number {
  const text = page ?? JSON.stringify(body)
  reply.writeHead(status, { ...(page === undefined ? { 'content-type': 'application/json' } : PAGE), 'x-content-type-options': 'nosniff', ...headers })
  reply.end(text)
  return status
}

/** What we say when it is our mistake, or when we wait for somebody ourselves. With 503 whoever called knows that asking again later helps. */
async function sorry(error: unknown): Promise<Refused> {
  printError('a call failed', error)
  if ((error instanceof NoAnswer && !error.mistake) || !await databaseAnswers()) return new Refused(503, 'Something that we need gives no answer right now. Please try again in a minute.')
  return new Refused(500, 'That did not work, and it is our mistake. Please try again in a minute.')
}

/** The parts of the address, as they were meant: J%C3%BCrgen is Jürgen. A plus stays a plus. */
function decode(parts: Record<string, string | undefined>): Record<string, string> {
  try {
    return Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, decodeURIComponent(part ?? '')]))
  } catch {
    throw new Refused(400, 'There is a % in this address that stands for no letter. Please write a real one as %25.')
  }
}

async function read(request: IncomingMessage): Promise<Buffer> {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of request) {
    size += part.length
    if (size > 1024 * 1024) throw new Refused(413, 'This is more than one megabyte. Please send less at once.')
    parts.push(part)
  }
  return Buffer.concat(parts)
}

function parse(raw: Buffer, headers: IncomingHttpHeaders): any {
  if (raw.length === 0) return undefined
  if (headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return Object.fromEntries(new URLSearchParams(raw.toString()))
  try {
    return JSON.parse(raw.toString())
  } catch {
    throw new Refused(400, 'This is not JSON. Please look for a comma or a quote that is missing.')
  }
}
