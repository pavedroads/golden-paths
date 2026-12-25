// A message that must not get lost: first it stands in the database, in the same transaction as the work it is about. Then it goes out.
import { setTimeout as wait } from 'node:timers/promises'
import { app, component } from './app.ts'
import { query, type Query } from './database.ts'
import { print } from './lines.ts'
import { beforeStop } from './stop.ts'
import { publish } from './topic.ts'
import { traceparent } from './traces.ts'

/** Inside together or answerOnce: await sendLater(query, 'refund-asked', id, { refund: id, amount: 500 }) */
export async function sendLater(inside: Query, topic: string, key: string, message: object): Promise<void> {
  await inside('insert into outbox (topic, key, message, trace) values ($1, $2, $3, $4)', [topic, key, JSON.stringify(message), traceparent()])
}

/** Sends what waits, twice a second. A message can go out twice, when two copies send it: the topic drops a key that it has just seen. */
export function startOutbox(): void {
  const topics = (app.components[component].uses ?? []).filter(name => app.resources?.[name]?.type === 'topic')
  if (!process.env.DB_URL || topics.length === 0) return
  let running: Promise<void> | undefined
  const send = () => { running ??= sendWaiting(topics).catch(() => print('the outbox waits', { level: 'warning' })).finally(() => { running = undefined }) }
  const clock = setInterval(send, 500)
  beforeStop(async () => {
    clearInterval(clock)
    await Promise.race([running, wait(5000)])          // what a topic that is away does not take now goes out after the next start
  })
}

// Not in a transaction: while the topic is away, it would stand still, and PostgreSQL ends one that does.
async function sendWaiting(topics: string[]): Promise<void> {
  for (const { id, topic, key, message, trace } of await query('select * from outbox where topic = any($1) order by id limit 50', [topics])) {
    await publish(topic, key, message, trace ?? undefined)
    await query('delete from outbox where id = $1', [id])
  }
}
