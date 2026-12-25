import { setTimeout as wait } from 'node:timers/promises'
import { run } from './platform/job.ts'

export const start = () => run(() => wait(60_000))
