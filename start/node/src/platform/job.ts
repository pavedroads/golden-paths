// Runs a job once and ends the program. The number at the end tells the platform whether it went well.
import { component } from './app.ts'
import { print } from './lines.ts'
import { stop } from './stop.ts'
import { trace } from './traces.ts'

export async function run(work: () => Promise<void>): Promise<void> {
  const start = Date.now()
  process.exitCode = 1             // whoever stops us half way gets a failed run, and not a good one
  print('started')
  await trace(component, 'inside', work)
  print('ended', { ms: Date.now() - start })
  await stop(0)
}
