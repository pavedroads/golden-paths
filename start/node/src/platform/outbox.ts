// A message that must not get lost: first it stands in the database, in the same transaction as the work it is about. Then it goes out.
import { setTimeout as wait } from 'node:timers/promises'
import { errors } from '@nats-io/transport-node'
import { app, component } from './app.ts'
import { Refused } from './callers.ts'
import { query, type Query } from './database.ts'
import { printError } from './lines.ts'
import { beforeStop } from './stop.ts'
import { publish } from './topic.ts'
import { traceparent } from './traces.ts'

const LARGEST = 1_000_000          // bytes, with the key. A topic takes one megabyte, and the trace has to fit in too

/** Inside together or answerOnce: await sendLater(query, 'refund-asked', id, { refund: id, amount: 500 }) */
export async function sendLater(inside: Query, topic: string, key: string, message: object): Promise<void> {
  const [{ size }] = await inside('insert into outbox (topic, key, message, trace) values ($1, $2, $3, $4) returning octet_length(message::text) + octet_length(key) as size', [topic, key, JSON.stringify(message), traceparent()])
  if (size > LARGEST) throw new Refused(413, 'This is more than one message can hold. Please send less at once.')
}

/** Sends what waits, twice a second. A message can go out twice, when two copies send it: the topic drops a key that it has just seen. */
export function startOutbox(): void {
  const topics = (app.components[component].uses ?? []).filter(name => app.resources?.[name]?.type === 'topic')
  if (!process.env.DB_URL || topics.length === 0) return
  let stopping = false
  const running = (async () => {
    while (!stopping) {
      const pause = await sendWaiting(topics).then(() => 500, error => { printError('the outbox waits', error, { level: 'warning' }); return 5000 })
      for (const end = Date.now() + pause; !stopping && Date.now() < end;) await wait(100)
    }
  })()
  beforeStop(async () => {
    stopping = true
    await Promise.race([running, wait(5000)])          // what a topic that is away does not take now goes out after the next start
  })
}

const stuck: string[] = []          // messages that no topic would take. They stay in the table until a person has looked

// Not in a transaction: while the topic is away, it would stand still, and PostgreSQL ends one that does.
async function sendWaiting(topics: string[]): Promise<void> {
  for (const { id, topic, key, message, trace } of await query('select * from outbox where topic = any($1) and id <> all($2::bigint[]) order by id limit 50', [topics, stuck])) {
    try {
      await publish(topic, key, message, trace ?? undefined)
    } catch (error) {
      if (!(error instanceof errors.InvalidArgumentError)) throw error          // the topic is away, so the others would not get out either
      stuck.push(id)
      printError('a message can not go out', error, { topic, key })
      continue
    }
    await query('delete from outbox where id = $1', [id])
  }
}
