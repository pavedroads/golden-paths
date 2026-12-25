// The component `starter-type`: it does the work behind each message of the topic `asked`.
import { once } from './platform/database.ts'
import { work } from './platform/topic.ts'

/** The same message can come twice. Its key is the same then, so the work is done once. */
export const take = (message: { id: string }, key: string) => once(key, async query => {
  await query('insert into work (component, id) values ($1, $2)', ['starter-type', message.id])
})

export const start = () => work('asked', take)
