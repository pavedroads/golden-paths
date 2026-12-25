// Messages between the components of this app. The platform gives <TOPIC>_URL to each component that has the topic under `uses` in app.yaml.
import { setTimeout as wait } from 'node:timers/promises'
import { jetstream, type JetStreamClient, type JsMsg } from '@nats-io/jetstream'
import { connect, headers } from '@nats-io/transport-node'
import { NoAnswer } from './calls.ts'
import { databaseAnswers } from './database.ts'
import { print, printError } from './lines.ts'
import { serve, FRONT } from './serve.ts'
import { setting } from './settings.ts'
import { beforeStop } from './stop.ts'
import { trace, traceparent } from './traces.ts'

const lines = new Map<string, Promise<JetStreamClient>>()
const addressOf = (topic: string) => new URL(setting(`${topic.toUpperCase().replaceAll('-', '_')}_URL`))

function open(topic: string): Promise<JetStreamClient> {
  if (!lines.has(topic)) lines.set(topic, (async () => {
    const { host, username, password } = addressOf(topic)
    const says = setInterval(() => print('waits for the topic', { topic, level: 'warning' }), 10_000)          // a new one needs a minute until it answers
    const connection = await connect({ servers: host, user: username, pass: password, maxReconnectAttempts: -1, waitOnFirstConnect: true }).finally(() => clearInterval(says))
    beforeStop(() => Promise.race([connection.drain(), wait(5000)]))
    return jetstream(connection)
  })())
  return lines.get(topic)!
}

/** Sends one message. The key says which piece of work it is about: with the same key it counts once. What must not get lost goes through outbox.ts. */
export async function publish(topic: string, key: string, message: object, from = traceparent()): Promise<void> {
  const more = headers()
  if (from) more.set('traceparent', from)
  await trace(`send ${topic}`, 'sends', async () => { await (await open(topic)).publish(topic, JSON.stringify(message), { msgID: key, headers: more }) }, from)
}

/** After how many seconds a message that failed comes again. When it fails after the last one too, it is put aside. */
const AGAIN = [5, 30, 120, 600]
let taken: string | undefined

/**
 * Takes the messages of one topic, one after the other: work('refund-asked', async (refund, key) => { … })
 * A message is done when the function ends well. When it fails, the others go on and it comes again. After five times it is put aside for a person.
 * When another app or our database is away, that is not the message's fault: we keep it and ask again until the answer comes.
 */
export async function work(topic: string, take: (message: any, key: string) => Promise<unknown>, again = AGAIN): Promise<void> {
  if (taken) throw new Error(`This worker takes the messages of ${taken}, and a worker takes them from one topic. Make another one for ${topic}: pave app add`)
  taken = topic
  const place = await (await open(topic)).consumers.get(topic, addressOf(topic).username)
  // Up to version 1.2.0 of the type the topic itself ends a message after five deliveries, and a stop counts as one.
  const topicEnds = (await place.info(true)).config.max_deliver! <= 5
  const failed = new Set<string>()          // different messages, one after the other. Three in a row mean that something is wrong with us
  const tries = new Map<string, number>()
  const asked = Promise.withResolvers<void>()
  let stopping = false
  await serve({}, { ...FRONT, isWell: () => failed.size < 3 })
  const ended = (async () => {
    while (!stopping) {
      try {
        const message = await place.next({ expires: 5000 })
        if (message) await takeOne(message)
      } catch (error) {
        printError('the topic does not answer', error, { topic })
        await wait(2000)
      }
    }
  })()
  beforeStop(() => { stopping = true; asked.resolve(); return ended })          // the message in our hands is finished first

  async function takeOne(message: JsMsg): Promise<void> {
    const key = message.headers?.get('Nats-Msg-Id') || `${topic}-${message.seq}`, start = Date.now()
    const longer = setInterval(() => message.working(), 10_000)          // after 30 seconds without a word it would come again
    await trace(`take ${topic}`, 'takes', async () => {
      while (!stopping) {
        try {
          await take(message.json(), key)
          message.ack()
          failed.clear()
          tries.delete(key)
          return print('message done', { topic, key, ms: Date.now() - start, count: message.info.deliveryCount })
        } catch (error) {
          const ours = !await databaseAnswers()
          if (!ours && !(error instanceof NoAnswer && !error.mistake)) return fail(message, key, error)
          const { called, code } = error as NoAnswer          // the code says what came instead of an answer, such as 503
          print(ours ? 'waits for the database' : 'waits for an answer', { topic, key, called, code, level: 'warning' })
        }
        await Promise.race([wait(5000), asked.promise])
      }
      message.nak()          // another copy, or the next program, goes on with it at once
    }, message.headers?.get('traceparent')).finally(() => clearInterval(longer))
  }

  function fail(message: JsMsg, key: string, error: unknown): void {
    const count = topicEnds ? message.info.deliveryCount : (tries.get(key) ?? 0) + 1, last = count > again.length
    failed.add(key)
    if (last) tries.delete(key); else tries.set(key, count)
    if (last && !topicEnds) message.term()
    else message.nak((again[count - 1] ?? 5) * 1000)
    printError(last ? 'message put aside' : 'message failed', error, { topic, key, count })
  }
}
