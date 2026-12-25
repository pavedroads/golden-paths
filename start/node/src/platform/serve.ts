// Answers calls over HTTP: finds the route, asks who calls, prints one line for each call, and stops without losing one.
import { once } from 'node:events'
import { createServer, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { callerOf, mayDo, Refused } from './callers.ts'
import { print, printError } from './lines.ts'
import { beforeStop } from './stop.ts'
import { trace } from './traces.ts'

export type Call = {
  caller: string                     // the name of the calling app, or `public`
  path: Record<string, string>       // the route /refunds/:id gives path.id
  query: URLSearchParams
  body: any                          // what came as JSON
  raw: Buffer                        // the same, letter for letter
  headers: IncomingHttpHeaders
}
export type Answer = { status?: number; body?: unknown; page?: string }
export type Route = {
  action: string                     // the word that a caller needs under `openTo` in app.yaml, or `anybody`
  answer: (call: Call) => Answer | Promise<Answer>
}

/** serve({ 'GET /refunds/:id': { action: 'read', answer: ({ path }) => ({ body: … }) } }) */
export async function serve(routes: Record<string, Route>, isWell = () => true) {
  const known = Object.entries(routes).map(([name, route]) => {
    const [method, pathname] = name.split(' ')
    return { ...route, name, method, pattern: new URLPattern({ pathname }) }
  })

  const server = createServer((request, reply) => {
    const start = Date.now()
    const url = URL.parse(request.url ?? '/', 'http://here') ?? new URL('http://here/')
    if (url.pathname === '/health') return isWell() ? send(reply, { body: { health: 'well' } }) : send(reply, { status: 503, body: { health: 'ill' } })
    const route = known.find(one => one.method === request.method && one.pattern.test(url))
    trace(route?.name ?? 'nothing here', 'answers', async () => {
      let caller = 'nobody', answer: Answer
      try {
        if (!route) throw new Refused(404, `There is nothing at ${request.method} ${url.pathname}.`)
        caller = callerOf(request.headers.authorization)
        if (route.action !== 'anybody') mayDo(caller, route.action)
        const raw = await read(request)
        answer = await route.answer({
          caller, path: route.pattern.exec(url)!.pathname.groups as Record<string, string>, query: url.searchParams,
          body: json(raw), raw, headers: request.headers
        })
      } catch (error) {
        const refused = error instanceof Refused
        if (!refused) printError('a call failed', error)
        answer = refused ? { status: error.status, body: { message: error.message } }
          : { status: 500, body: { message: 'That did not work, and it is our mistake. Please try again in a minute.' } }
      }
      send(reply, answer)
      print('call', { method: request.method, route: route?.name, status: answer.status ?? 200, ms: Date.now() - start, caller })
    }, request.headers.traceparent as string | undefined)
  })

  // The proxies in front close a quiet connection after an hour. If we did it first, a call could arrive at a closing one and be lost.
  server.keepAliveTimeout = 65 * 60_000
  server.listen(Number(process.env.PORT ?? 8080))
  await once(server, 'listening')
  beforeStop(async () => {
    const quiet = setInterval(() => server.closeIdleConnections(), 100)
    await new Promise(closed => server.close(closed))        // every call that is under way still gets its answer
    clearInterval(quiet)
  })
  print('ready', { port: (server.address() as AddressInfo).port })
}

function send(reply: ServerResponse, { status = 200, body, page }: Answer): void {
  reply.writeHead(status, page === undefined ? { 'content-type': 'application/json' }
    : { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'self'; style-src 'unsafe-inline'" })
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

function json(raw: Buffer): any {
  if (raw.length === 0) return undefined
  try {
    return JSON.parse(raw.toString())
  } catch {
    throw new Refused(400, 'This is not JSON. Please look for a comma or a quote that is missing.')
  }
}
