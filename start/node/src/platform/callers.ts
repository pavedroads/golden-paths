// Who calls, and may they do this? The wall around the app lets only those in that stand under `openTo` in app.yaml.
// Here we see which of them it is, and look at the actions behind its name.
import { createPublicKey, verify } from 'node:crypto'
import { app, component } from './app.ts'

/** A call that we refuse. The caller gets the number and the text, so write for a person: what happened, and what to do now. */
export class Refused extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The name of the calling app, from the pass that the cluster signed for it. Without a pass: public. */
export function callerOf(authorization: string | undefined, keys = process.env.CALLER_KEYS ?? ''): string {
  if (!authorization) return 'public'
  try {
    const [head, body, seal] = authorization.replace('Bearer ', '').split('.')
    const { kid } = read(head), pass = read(body)
    const key = JSON.parse(keys).keys.find((one: { kid: string }) => one.kid === kid)
    const signed = verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(seal, 'base64url'))
    const [, name] = /^dp-pavedroads-(.+)-(?:development|staging|production|preview)-[0-9a-f]{8}$/.exec(pass['kubernetes.io'].namespace) ?? []
    if (signed && name && pass.exp * 1000 > Date.now() && [pass.aud].flat().includes(app.name)) return name.replace(/-pr-\d+$/, '')
  } catch {
    // No pass at all, or without the keys of the cluster. It gets the same answer as a wrong one.
  }
  throw new Refused(401, `This pass is not good for ${app.name}. Read the file /run/passes/${app.name} again for each call: a pass ends after an hour.`)
}
const read = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString())

export function mayDo(caller: string, action: string, openTo = app.components[component]?.openTo ?? {}): void {
  const may = Array.isArray(openTo) ? openTo.includes(caller) : openTo[caller]?.includes(action)
  if (!may) throw new Refused(403, `${caller} may not "${action}" at ${app.name}. This line in the app.yaml of ${app.name} would open it, under ${component}: openTo: {${caller}: [${action}]}`)
}
