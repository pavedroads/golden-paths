// Says where the time of a call went, in the language of OpenTelemetry (OTLP as JSON). A trace follows a call from app to app.
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes } from 'node:crypto'
import { app, component } from './app.ts'
import { beforeStop } from './stop.ts'

type Place = { trace: string; span: string }
const KINDS = { inside: 1, answers: 2, calls: 3, sends: 4, takes: 5 }
const collector = process.env.OTEL_EXPORTER_OTLP_ENDPOINT
const places = new AsyncLocalStorage<Place>()
let waiting: object[] = []

/** The trace that the running piece of work belongs to. */
export const here = () => places.getStore()

/** Travels with a call or a message, so that the next app goes on with the same trace (W3C Trace Context). */
export const traceparent = () => { const place = here(); return place ? `00-${place.trace}-${place.span}-01` : undefined }

/** Measures one piece of work: await trace('make the file', 'inside', () => makeFile()) */
export async function trace<T>(name: string, kind: keyof typeof KINDS, work: () => Promise<T>, from?: string): Promise<T> {
  const [, given, before] = /^00-([0-9a-f]{32})-([0-9a-f]{16})-/.exec(from ?? '') ?? []
  const parent = given ? { trace: given, span: before } : here()
  if (kind === 'calls' && !parent) return work()        // a question to the database while the program starts belongs to nobody's call
  const place = { trace: parent?.trace ?? randomBytes(16).toString('hex'), span: randomBytes(8).toString('hex') }
  const start = Date.now()
  let code = 2
  try {
    const result = await places.run(place, work)
    code = 1
    return result
  } finally {
    if (collector && waiting.length < 1000) waiting.push({
      traceId: place.trace, spanId: place.span, parentSpanId: parent?.span, name, kind: KINDS[kind],
      startTimeUnixNano: `${start}000000`, endTimeUnixNano: `${Date.now()}000000`, status: { code }
    })
  }
}

/** Sends what is waiting. When nobody takes it, it is lost: the app never waits for this. */
async function send(): Promise<void> {
  if (waiting.length === 0) return
  const resource = { attributes: [{ key: 'service.name', value: { stringValue: `${app.name}-${component}` } }] }
  const body = JSON.stringify({ resourceSpans: [{ resource, scopeSpans: [{ scope: { name: app.name }, spans: waiting }] }] })
  waiting = []
  await fetch(`${collector}/v1/traces`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(2000) }).catch(() => {})
}
setInterval(send, 2000).unref()
beforeStop(send)
