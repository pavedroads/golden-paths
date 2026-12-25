// A message that must not get lost: first it stands in the database, in the same transaction as the work it is about. Then it goes out.
import { app, component } from './app.ts'
import { together, type Query } from './database.ts'
import { print } from './lines.ts'
import { beforeStop } from './stop.ts'
import { publish } from './topic.ts'
import { traceparent } from './traces.ts'

/** Inside together or answerOnce: await sendLater(query, 'refund-asked', id, { refund: id, amount: 500 }) */
export async function sendLater(query: Query, topic: string, key: string, message: object): Promise<void> {
  await query('insert into outbox (topic, key, message, trace) values ($1, $2, $3, $4)', [topic, key, JSON.stringify(message), traceparent()])
}

/** Sends what waits, twice a second. Copies do not get in each other's way, and a message that goes out twice counts once. */
export function startOutbox(): void {
  const topics = (app.components[component].uses ?? []).filter(name => app.resources?.[name]?.type === 'topic')
  if (!process.env.DB_URL || topics.length === 0) return
  let running: Promise<void> | undefined
  const send = () => { running ??= sendWaiting(topics).catch(() => print('the outbox waits', { level: 'warning' })).finally(() => { running = undefined }) }
  const clock = setInterval(send, 500)
  beforeStop(async () => { clearInterval(clock); await running })
}

const sendWaiting = (topics: string[]) => together(async query => {
  for (const { id, topic, key, message, trace } of await query('select * from outbox where topic = any($1) order by id limit 50 for update skip locked', [topics])) {
    await publish(topic, key, message, trace ?? undefined)
    await query('delete from outbox where id = $1', [id])
  }
})
