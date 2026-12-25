// Who calls, and may they do this? The wall around the app lets only those in that stand under `openTo` in app.yaml.
// Here we see which of them it is, and look at the actions behind its name.
import { createPublicKey, verify } from 'node:crypto'
import { app, component } from './app.ts'

/** A call that we refuse. The caller gets the number, the text, and a page that helps. Write for a person: what happened, what to do now. */
export class Refused extends Error {
  status: number
  page: string
  constructor(status: number, message: string, page = `https://github.com/pavedroads/${app.name}#readme`) {
    super(message)
    this.status = status
    this.page = page
  }
}

const openTo = app.components[component]?.openTo ?? {}

/**
 * The name of the calling app, from the pass that the cluster signed for it. Without a pass: public.
 * An agent from outside shows a key of ours and no pass. Then this says `agents`, and the route has to look at the key.
 */
export function callerOf(authorization: string | undefined, keys = process.env.CALLER_KEYS ?? '', open = openTo): string {
  if (!authorization) return 'public'
  const [head, body, seal] = authorization.replace('Bearer ', '').split('.')
  if (!seal && 'agents' in open) return 'agents'
  try {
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

export function mayDo(caller: string, action: string, open = openTo): void {
  const may = Array.isArray(open) ? open.includes(caller) : open[caller]?.includes(action)
  if (!may) throw new Refused(403, `${caller} may not "${action}" at ${app.name}. This line in the app.yaml of ${app.name} would open it, under ${component}: openTo: {${caller}: [${action}]}`)
}
