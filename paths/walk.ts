// The practice run of one path: walks it with the command `pave`, as a person would, and holds it against its promise.
//   node paths/walk.ts start-an-app practice-2026-12           from the first command to the undo
//   node paths/walk.ts start-an-app practice-2026-12 --plan    only asks what would happen. For the nights between
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from 'yaml'

/** What Pave remembers of one ask: GET /v1/records/R-1077. The rest of it does not matter here. */
export type RunRecord = { record: string, state: string, asked: { at: string }, agreed?: { at: string }[], entries: { at: string, what: string, data?: { says?: string } }[] }
/** Types one command. It waits until all is over, and throws `Failed` when the command ends badly. */
export type Pave = (...words: string[]) => any
export type Walk = {
  /** The first command of the path, for the plan too. */
  ask: (app: string) => string[]
  /** The clock of the promise starts with the ask, or with the yes. */
  from: 'asked' | 'agreed'
  /** Sees for itself that the result is there. */
  look: (pave: Pave, app: string) => boolean
  undo?: { ask: (app: string) => string[], within?: string }
}
export type Result = {
  path: string, version: number, app: string, began: string, plan?: true, record?: string
  kept?: boolean, took?: number, within: number, slowest?: string, steps?: { what: string, seconds: number }[], undoTook?: number, why?: string
}

class Failed extends Error {
  exit: number
  constructor(exit: number, message: string) { super(message); this.exit = exit }
}

const UNITS: Record<string, number> = { s: 1, minute: 60, hour: 3600, day: 86_400 }
const secondsOf = (time: string) => Number(time.split(' ')[0]) * UNITS[time.split(' ')[1].replace(/(?<=..)s$/, '')]
const between = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 1000)

/** With --json the command says a no as JSON too. */
const messageOf = (text: string): string | undefined => { try { return JSON.parse(text).message } catch { return undefined } }

const paveWithin = (seconds: number): Pave => (...words) => {
  const ran = spawnSync(process.env.PAVE ?? 'pave', [...words, '--json'], { encoding: 'utf8', timeout: seconds * 1000 })
  if ((ran.error as NodeJS.ErrnoException)?.code === 'ETIMEDOUT') throw new Failed(9, `pave ${words.slice(0, 2).join(' ')} gave no answer within ${minutes(seconds)}`)
  if (ran.error) throw new Failed(9, `pave did not start: ${ran.error.message}`)
  if (ran.status !== 0) throw new Failed(ran.status ?? 9, `pave ${words.slice(0, 2).join(' ')} ended with ${ran.status}: ${messageOf(ran.stdout) ?? messageOf(ran.stderr) ?? ran.stderr.trim()}`)
  try { return JSON.parse(ran.stdout) } catch { throw new Failed(9, `pave ${words.slice(0, 2).join(' ')} answered with something that is not JSON`) }
}

/** A walk without a record of what happened proves nothing. */
function recordOf(answer: any): RunRecord {
  if (!answer?.asked?.at || !answer.entries?.length) throw new Failed(9, 'pave answered without a record of what it did')
  return answer
}

export async function walk(name: string, app: string, plan = false): Promise<Result> {
  // A practice yes opens these names only. Nobody shall practise on an app that people need.
  if (!/^practice-[a-z0-9-]{1,11}$/.test(app)) throw new Error(`${app} is no practice app. Its name has to begin with practice- and may have 20 letters.`)
  const path = parse(readFileSync(join(import.meta.dirname, `${name}.yaml`), 'utf8'))
  const { walk } = await import(`../${path.test}/walk.ts`) as { walk: Walk }
  const result: Result = { path: name, version: path.version, app, began: new Date().toISOString(), within: secondsOf(path.wePromise.within) }
  const pave = paveWithin(Number(process.env.PAVE_SECONDS ?? result.within + 600))          // the promise and ten minutes more
  try {
    if (plan) return pave(...walk.ask(app), '--plan'), { ...result, plan: true }
    const record = recordOf(pave(...walk.ask(app), '--wait')), end = record.entries.at(-1)!.at
    if (walk.from === 'agreed' && !record.agreed?.length) throw new Failed(9, 'pave says that it is done, and nobody said yes')
    const from = walk.from === 'asked' ? record.asked.at : record.agreed!.at(-1)!.at
    const steps = record.entries.slice(1).map((entry, i) => ({ what: entry.data?.says ?? entry.what, seconds: between(record.entries[i].at, entry.at) }))
    Object.assign(result, { record: record.record, took: between(from, end), steps, slowest: steps.toSorted((a, b) => b.seconds - a.seconds)[0]?.what })
    if (!walk.look(pave, app)) throw new Failed(9, 'Pave says that it is done, but the result is not there')
    if (walk.undo) {
      const undone = recordOf(pave(...walk.undo.ask(app), '--wait'))
      result.undoTook = between(undone.asked.at, undone.entries.at(-1)!.at)
    }
    const late = result.took! > result.within, lateBack = walk.undo?.within && result.undoTook! > secondsOf(walk.undo.within)
    return { ...result, kept: !late && !lateBack, ...late ? { why: `took ${minutes(result.took!)}, the promise is ${path.wePromise.within}. Slowest: ${result.slowest}` } : lateBack ? { why: `the way back took ${minutes(result.undoTook!)}, the promise is ${walk.undo!.within}` } : {} }
  } catch (error) {
    // Whatever happens, the night gets its line. An answer that we did not expect is a broken path too.
    return { ...result, kept: false, why: error instanceof Failed ? error.message : `the walk itself broke: ${(error as Error).message}` }
  }
}
const minutes = (seconds: number) => `${Math.floor(seconds / 60)} min ${seconds % 60} s`

if (import.meta.main) {
  const [name, app, plan] = process.argv.slice(2)
  if (!name || !app) { console.error('Which path, and which practice app? Such as: node paths/walk.ts start-an-app practice-2026-12 --plan'); process.exit(3) }
  const result = await walk(name, app, plan === '--plan')
  console.log(JSON.stringify(result))
  console.error(result.plan ? `${name}: the plan is good. A plan is no run.` : result.kept ? `${name}: kept, in ${minutes(result.took!)}` : `${name}: BROKEN, ${result.why}`)
  process.exitCode = result.plan || result.kept ? 0 : 1
}
