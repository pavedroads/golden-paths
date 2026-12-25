// Who calls, and may they do this? The wall around the app lets only those in that stand under `openTo` in app.yaml.
// Here we see which of them it is, and look at the actions behind its name.
import { createPublicKey, verify } from 'node:crypto'
import type { IncomingHttpHeaders } from 'node:http'
import { app, component } from './app.ts'

/** A call that we refuse. The caller gets the number, the text, and a page that helps. Write for a person: what happened, what to do now. */
export class Refused extends Error {
  status: number
  page: string
  constructor(status: number, message: string, page = 'https://github.com/pavedroads/product-starter-type-starter-app#readme') {
    super(message)
    this.status = status
    this.page = page
  }
}

type OpenTo = string[] | Record<string, string[]>
export type Who = {
  caller: string           // the calling app, `staff`, `agents`, `public`, or partner/<name>
  person?: string          // for `staff`: the name of the person who is signed in
  agent?: any              // for `agents`: what your agentOf gave back
}
/** Looks at the key of an agent from outside, and gives back who it is. For a key that is not ours it gives back nothing. */
export type AgentOf = (key: string) => unknown

const openTo = app.components[component]?.openTo ?? {}
const names = (open: OpenTo) => Array.isArray(open) ? open : Object.keys(open)
const groups = (open: OpenTo) => names(open).filter(name => name === 'staff' || name.startsWith('team/'))

/** Who stands at the front door. A pass proves an app, a key an agent. The company sign-in in front of us writes down who is there. */
export async function whoCalls({ authorization, 'x-pavedroads-person': person }: IncomingHttpHeaders, agentOf?: AgentOf, open: OpenTo = openTo, keys?: string): Promise<Who> {
  if (authorization && names(open).includes('agents')) {
    const agent = await agentOf?.(authorization.replace('Bearer ', ''))
    if (agent) return { caller: 'agents', agent }
    if (authorization.split('.').length < 3) throw new Refused(401, `This key is not good for ${app.name}. Please look whether all of it is there, or ask ${app.owner} for a new one.`)
  }
  if (!authorization && typeof person === 'string' && groups(open).length > 0) return { caller: 'staff', person }
  return { caller: callerOf(authorization, keys) }
}

/** What app.yaml opens although this program could not tell who comes in. Then it does not start. */
export function openByMistake(agentOf?: AgentOf, open: OpenTo = openTo): string | undefined {
  if (names(open).includes('agents') && !agentOf) return 'app.yaml opens this component to agents, and nobody looks at their keys. Write: serve(routes, { ...FRONT, agentOf: key => ... })'
  if (groups(open).length > 0 && names(open).some(name => !name.includes('/') && !['public', 'staff'].includes(name))) return 'app.yaml opens this component to our own people and to apps. An app could say that it is a person, so give each of them a component'
}

/** The name of the calling app, from the pass that the cluster signed for it. Without a pass: public. */
export function callerOf(authorization: string | undefined, keys = process.env.CALLER_KEYS ?? ''): string {
  if (!authorization) return 'public'
  try {
    const [head, body, seal] = authorization.replace('Bearer ', '').split('.')
    const { kid } = read(head), pass = read(body), { namespace, serviceaccount } = pass['kubernetes.io']
    const key = JSON.parse(keys).keys.find((one: { kid: string }) => one.kid === kid)
    const signed = verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(seal, 'base64url'))
    // The account of a program is called refunds.api, and it lives in a cell of ours.
    if (signed && namespace.startsWith('dp-pavedroads-') && pass.exp * 1000 > Date.now() && [pass.aud].flat().includes(app.name))
      return serviceaccount.name.split('.')[0].replace(/-pr-\d+$/, '')
  } catch {
    // No pass at all, or we have no keys of the cluster. It gets the same answer as a wrong one.
  }
  throw new Refused(401, `This pass is not good for ${app.name}. Read the file /run/passes/${app.name} again for each call: a pass ends after an hour.`)
}
const read = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString())

export function mayDo(caller: string, action: string, open: OpenTo = openTo): void {
  if (caller === app.name) return          // another component of this app, which says so under `uses`
  // The sign-in says who a person is, and not in which team. So they may do what every group of ours in app.yaml may do.
  const who = caller === 'staff' ? groups(open) : [caller]
  if (who.length > 0 && who.every(name => Array.isArray(open) ? open.includes(name) : open[name]?.includes(action))) return
  if (caller === 'public') throw new Refused(403, `This call came without a pass, so ${app.name} does not know who wants to "${action}". An app of ours sends what stands in its file /run/passes/${app.name} with each call.`)
  throw new Refused(403, `${caller} may not "${action}" at ${app.name}. This line in the app.yaml of ${app.name} would open it, under ${component}: openTo: {${caller}: [${action}]}`)
}
