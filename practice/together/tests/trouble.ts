// Things that go wrong on a bad day.
import { setTimeout as wait } from 'node:timers/promises'
import { docker, SET } from '../src/docker.ts'
import { job } from '../src/run.ts'
import { change, linesOf } from './stores.ts'

/** Switches a program off in the middle of its work, as a broken computer does. Like Kubernetes, somebody starts it again a moment later. */
export async function kill(name: string): Promise<void> {
  await docker('kill', `${SET}-${name}`)
  await wait(1500)
  await docker('start', `${SET}-${name}`)
}

/** Holds a whole program: it takes calls, and answers when it goes on. The answer lets it go on. */
export const pause = (name: string) => async () => {
  await docker('pause', `${SET}-${name}`)
  return () => docker('unpause', `${SET}-${name}`)
}

/** Holds payouts at the one line of its code that writes this column. What it wanted to write is lost when we let go. */
export const holdAt = (table: string, column: string) => async () => {
  await change('payouts', `create or replace function hold() returns trigger language plpgsql as 'begin perform pg_sleep(60); return new; end';
    create trigger hold before update of ${column} on ${table} for each row execute function hold()`)
  return async () => {
    await change('payouts', "select pg_terminate_backend(pid) from pg_stat_activity where wait_event = 'PgSleep'")
    await change('payouts', `drop trigger hold on ${table}`)
  }
}

/** Starts the payout job, holds it, and switches it off when `isThere` says that it stands at that place. Gives the number with which it ended: 137 is a kill. */
export async function killPayouts(hold: () => Promise<() => Promise<unknown>>, isThere: () => Promise<boolean>): Promise<number> {
  const letGo = await hold(), run = job('payouts', 'payout-file')
  try {
    for (const end = Date.now() + 20_000; !await isThere(); await wait(50)) if (Date.now() > end) throw new Error('The job never came to the place where we wanted to switch it off.')
    await docker('kill', await docker('ps', '--quiet', '--filter', `name=${SET}-payouts-payout-file-run`))
  } finally {
    await letGo()
  }
  return (await run).code
}

/** Sends every message once more, with a new key, so the topic can't know it again. */
export async function sendTwice(): Promise<void> {
  const again = (app: string, topic: string, thing: string, words: string) => change(app, `
    insert into outbox (topic, key, message) select '${topic}', 'again:' || ${thing}, to_jsonb(one)
    from (select ${words}, to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from ${app} where state <> 'asked' and state <> 'declined') one`)
  await again('payments', 'payment-made', 'payment', 'payment, business, amount, fee, currency')
  await again('refunds', 'refund-asked', 'refund', 'refund, payment, business, amount, currency')
}

/** How many of those a worker has done, by its own lines. */
export const doneAgain = async (worker: string): Promise<number> =>
  new Set((await linesOf(worker)).filter(line => line.includes('"message done"')).map(line => JSON.parse(line).key).filter(key => key.startsWith('again:'))).size
