// The component `starter-type`: a job that does the work of one day, starts when app.yaml says so, and ends.
import { once } from './platform/database.ts'
import { run } from './platform/job.ts'
import { print } from './platform/lines.ts'

/** A second run on the same day changes nothing, whoever starts it. The platform tries exactly this in staging. */
export const workOf = (day: string) => once(day, async query => {
  await query('insert into days (component, day) values ($1, $2)', ['starter-type', day])
})

export const start = () => run(async () => {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())       // 2026-12-25
  print(await workOf(day) ? 'the work of this day is done' : 'this day was done before, so nothing changed')
})
