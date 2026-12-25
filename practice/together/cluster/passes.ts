// Gives each component a pass for every app that it calls: a file, good for one app and one hour, and fresh before it ends.
import { sign } from 'node:crypto'
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import type { Program } from './main.ts'

const HOUR = 3600, EVERY = 20 * 60_000
const text = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')

function passFor({ app, component, namespace }: Program, called: string, key: string): string {
  const said = `${text({ alg: 'RS256', kid: 'together' })}.${text({
    aud: [called], exp: Math.floor(Date.now() / 1000) + HOUR,
    'kubernetes.io': { namespace, serviceaccount: { name: `${app}.${component}` } }
  })}`
  return `${said}.${sign('RSA-SHA256', Buffer.from(said), key).toString('base64url')}`
}

export function handOut(key: string, programs: Program[]): void {
  for (const program of programs) {
    const folder = `/run/passes/${program.full}`
    mkdirSync(folder, { recursive: true })
    for (const called of program.calls) {
      writeFileSync(`${folder}/.${called}`, passFor(program, called, key))
      renameSync(`${folder}/.${called}`, `${folder}/${called}`)          // whoever reads it finds the old one or the new one, and never a half
    }
  }
  setTimeout(() => handOut(key, programs), EVERY)
}
