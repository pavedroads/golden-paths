// Messages between the components of this app. The platform gives <TOPIC>_URL to each component that has the topic under `uses` in app.yaml.
import { setTimeout as wait } from 'node:timers/promises'
import { jetstream, type JetStreamClient, type JsMsg } from '@nats-io/jetstream'
import { connect, headers } from '@nats-io/transport-node'
import { NoAnswer } from './calls.ts'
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
    const connection = await connect({ servers: host, user: username, pass: password, maxReconnectAttempts: -1, waitOnFirstConnect: true })
    beforeStop(() => connection.drain())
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

/**
 * Takes the messages of a topic, one after the other: work('refund-asked', async (refund, key) => { … })
 * A message is done when the function ends well. When it fails, it comes again, five times in all, and is then put aside for a person.
 * When another app gives no answer, that is not the message's fault: we keep it and ask again until the answer comes.
 */
export async function work(topic: string, take: (message: any, key: string) => Promise<unknown>): Promise<void> {
  const failed = new Set<string>()        // different messages, one after the other. Three in a row mean that something is wrong with us
  let stopping = false
  const messages = await (await open(topic)).consumers.get(topic, addressOf(topic).username)
  await serve({}, { ...FRONT, isWell: () => failed.size < 3 })
  const ended = (async () => {
    while (!stopping) {
      try {
        const message = await messages.next({ expires: 5000 })
        if (message) await takeOne(message)
      } catch (error) {
        printError('the topic does not answer', error, { topic })
        await wait(2000)
      }
    }
  })()
  beforeStop(() => { stopping = true; return ended })          // the message in our hands is finished first

  async function takeOne(message: JsMsg): Promise<void> {
    const key = message.headers?.get('Nats-Msg-Id') || `${topic}-${message.seq}`, start = Date.now()
    const longer = setInterval(() => message.working(), 10_000)          // after 30 seconds without a word it would come again
    await trace(`take ${topic}`, 'takes', async () => {
      try {
        while (!stopping) {
          try {
            await take(message.json(), key)
            message.ack()
            failed.clear()
            return print('message done', { topic, key, ms: Date.now() - start, count: message.info.deliveryCount })
          } catch (error) {
            if (!(error instanceof NoAnswer)) throw error
            print('waits for an answer', { topic, key, level: 'warning' })
            await wait(5000)
          }
        }
      } catch (error) {
        failed.add(key)
        message.nak(5000)
        printError('message failed', error, { topic, key, count: message.info.deliveryCount })
      } finally {
        clearInterval(longer)
      }
    }, message.headers?.get('traceparent'))
  }
}
