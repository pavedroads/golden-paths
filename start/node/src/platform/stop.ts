// Ends the program without leaving anything half done. The platform asks with SIGTERM. After that a worker has 60 seconds, and everybody else 35.
import { setTimeout as wait } from 'node:timers/promises'
import { app, component } from './app.ts'

const tasks: (() => Promise<unknown>)[] = []
const LONGEST = app.components[component]?.type === 'worker' ? 50_000 : 28_000

/** What has to end well before the program does. The last one that was named goes first. */
export const beforeStop = (task: () => Promise<unknown>) => { tasks.unshift(task) }

let stopping: Promise<never> | undefined
/**
 * However often it is called, it stops once: Ctrl+C in a terminal can bring two signals, and a job may end while the platform asks.
 * A database or a topic that is away does not hold it up: each task has its time, and then the next one has its turn.
 */
export const stop = (code = process.exitCode): Promise<never> => stopping ??= (async () => {
  const { printError } = await import('./lines.ts')          // not above, because lines.ts needs this file
  const end = Date.now() + LONGEST
  for (const task of tasks) try {
    await Promise.race([task(), wait(Math.max(end - Date.now(), 1000)).then(() => { throw new Error('It took too long.') })])
  } catch (error) {
    printError('did not end well', error, { level: 'warning' })
  }
  process.exit(code)
})()
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stop())
