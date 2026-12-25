// Ends the program without leaving anything half done. The platform asks with SIGTERM, and then waits 45 seconds, for a worker 60.
const tasks: (() => Promise<unknown>)[] = []

/** What has to end well before the program does. The last one that was named goes first. */
export const beforeStop = (task: () => Promise<unknown>) => { tasks.unshift(task) }

export async function stop(code = process.exitCode): Promise<never> {
  for (const task of tasks) await task()
  process.exit(code)
}
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => stop())
