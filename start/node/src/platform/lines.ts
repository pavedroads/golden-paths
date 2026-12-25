// Prints one line of JSON for each thing that happened. The platform collects them: pave app logs starter-app
import { component } from './app.ts'
import { here } from './traces.ts'

// Only these fields leave the program, because a line must never hold personal data.
// Before you add one, ask: could it ever say something about a person? A number of our own is fine. A name or an account never is.
const MAY_STAY = ['level', 'known', 'method', 'route', 'status', 'ms', 'port', 'caller', 'called', 'count', 'key', 'topic', 'step', 'error', 'code', 'at']

type Fields = Record<string, string | number | undefined>

export function print(event: string, fields: Fields = {}): void {
  const kept = Object.entries(fields).filter(([name]) => MAY_STAY.includes(name))
  const hidden = Object.keys(fields).length - kept.length
  console.log(JSON.stringify({ time: new Date().toISOString(), level: 'info', component, event, ...Object.fromEntries(kept), ...here(), ...(hidden ? { hidden } : {}) }))
}

/** The text of an error may repeat what somebody typed. So the line says which error it was and where, and not its text. */
export function printError(event: string, thrown: unknown, fields: Fields = {}): void {
  const error = thrown as Error & { code?: string | number }
  const places = (error?.stack ?? '').split('\n').filter(line => line.includes('/src/') && !line.includes('node_modules'))
  const at = (places.find(line => !line.includes('/platform/')) ?? places[0])?.replace(/.*\/src\//, 'src/').replace(')', '')
  print(event, { level: 'error', error: error?.constructor?.name, code: error?.code, at, ...fields })
  if (process.stderr.isTTY) console.error(thrown)      // somebody runs it on their own laptop
}
