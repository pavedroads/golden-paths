import { once } from './platform/database.ts'
import { work } from './platform/topic.ts'

export const start = () => work('asked', (message, key) => once(key, async query => {
  await query('insert into work (component, id) values ($1, $2)', ['mailer', message.id])
}))
