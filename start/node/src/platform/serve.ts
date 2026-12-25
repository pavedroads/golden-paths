// Answers calls over HTTP: finds the route, asks who calls, prints one line for each call, and stops without losing one.
import { once } from 'node:events'
import { createServer, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { callerOf, mayDo, Refused } from './callers.ts'
import { databaseAnswers } from './database.ts'
import { print, printError } from './lines.ts'
import { beforeStop } from './stop.ts'
import { trace } from './traces.ts'

export type Call = {
  caller: string                     // the calling app, `public`, `agents`, or partner/<name>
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
type Door = { port: number; whoCalls: (request: IncomingMessage, path: string) => string; isWell?: () => boolean }

/** Where other apps, people and agents come in. */
export const FRONT: Door = { port: Number(process.env.PORT ?? 8080), whoCalls: request => callerOf(request.headers.authorization) }

/** Where partners answer, at /callbacks/<partner>. The address proves nothing: look at the signature in your route. */
export const PARTNERS: Door = { port: Number(process.env.CALLBACK_PORT ?? 8082), whoCalls: (_, path) => `partner/${path.split('/')[2]}` }

// A page of ours loads only what we serve ourselves.
const PAGE = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; style-src 'self'; img-src 'self'; script-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
}

/** serve({ 'GET /refunds/:id': { action: 'read', answer: ({ path }) => ({ body: … }) } }) */
export async function serve(routes: Record<string, Route>, { port, whoCalls, isWell = () => true }: Door = FRONT): Promise<void> {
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
      let caller = 'nobody', answer: Answer
      try {
        if (!route) throw new Refused(404, 'There is nothing at this address.')
        caller = whoCalls(request, url.pathname)
        if (route.action !== 'anybody') mayDo(caller, route.action)
        const raw = await read(request), path = route.pattern.exec(url)!.pathname.groups as Record<string, string>
        answer = await route.answer({ caller, path, query: url.searchParams, body: parse(raw, request.headers), raw, headers: request.headers })
      } catch (error) {
        const refused = error instanceof Refused ? error : new Refused(500, 'That did not work, and it is our mistake. Please try again in a minute.')
        if (error !== refused) printError('a call failed', error)
        answer = { status: refused.status, body: { message: refused.message, page: refused.page } }
      }
      send(reply, answer)
      print('call', { method: request.method, route: route?.name, status: answer.status ?? 200, ms: Date.now() - start, caller })
    }, request.headers.traceparent as string | undefined)
  })

  // The proxies in front close a quiet connection after an hour. If we did it first, a call could arrive at a closing one and be lost.
  server.keepAliveTimeout = 65 * 60_000
  // On a laptop pave says 127.0.0.1 here, so nobody else in a café reaches the app. In a cluster the wall around the app does that.
  server.listen(Number(port), process.env.LISTEN_ON)
  await once(server, 'listening')
  beforeStop(async () => {
    const quiet = setInterval(() => server.closeIdleConnections(), 100)
    await new Promise(closed => server.close(closed))        // every call that is under way still gets its answer
    clearInterval(quiet)
  })
  print('ready', { port: (server.address() as AddressInfo).port })
}

function send(reply: ServerResponse, { status = 200, body, page, headers }: Answer): void {
  reply.writeHead(status, { ...(page === undefined ? { 'content-type': 'application/json' } : PAGE), 'x-content-type-options': 'nosniff', ...headers })
  reply.end(page ?? JSON.stringify(body))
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
