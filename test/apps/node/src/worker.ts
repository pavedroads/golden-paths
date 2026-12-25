import { call } from './platform/calls.ts'
import { once } from './platform/database.ts'
import { work } from './platform/topic.ts'

export const start = () => work('asked', (message, key) => once(key, async query => {
  if (message.id === 'broken') throw new Error('broken')
  if (message.id.startsWith('pay')) await call('payments', 'POST /holds', { key })
  await query('insert into work (id) values ($1)', [message.id])
}))
