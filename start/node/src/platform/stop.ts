// Ends the program without leaving anything half done. The platform asks with SIGTERM, and then waits 45 seconds, for a worker 60.
const tasks: (() => Promise<unknown>)[] = []

/** What has to end well before the program does. The last one that was named goes first. */
export const beforeStop = (task: () => Promise<unknown>) => { tasks.unshift(task) }

let stopping: Promise<never> | undefined
/** However often it is called, it stops once: Ctrl+C in a terminal can bring two signals, and a job may end while the platform asks. */
export const stop = (code = process.exitCode): Promise<never> => stopping ??= (async () => {
  for (const task of tasks) await task()
  process.exit(code)
})()
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stop())
