// Looks into the databases and the topics themselves, past every app.
import { docker, SET } from '../src/docker.ts'

/** Runs words of SQL as the administrator, in the database of one app. */
export const change = (app: string, words: string) => docker('exec', `${SET}-postgres`, 'psql', '--host', '127.0.0.1', '--username', 'postgres', '--dbname', app,
  '--tuples-only', '--no-align', '--quiet', '--set', 'ON_ERROR_STOP=1', '--command', words)

export const sql = async (app: string, question: string): Promise<any[]> =>
  JSON.parse(await change(app, `with question as (${question}) select coalesce(json_agg(question), '[]') from question`))

/** Everything that a component said, all its copies together. */
export async function linesOf(full: string): Promise<string[]> {
  const copies = (await docker('ps', '--all', '--filter', `name=^${SET}-${full}`, '--format', '{{.Names}}')).split('\n')
  return (await Promise.all(copies.map(name => docker('logs', name)))).join('\n').split('\n')
}

/** Messages that somebody still has to send or to work through, in sentences. */
export async function waitingMessages(): Promise<string[]> {
  const [payments, refunds, topics] = await Promise.all([
    sql('payments', 'select id from outbox'), sql('refunds', 'select id from outbox'),
    docker('exec', `${SET}-nats`, 'wget', '-q', '-O-', 'http://127.0.0.1:8222/jsz?consumers=true')
  ])
  const workers = JSON.parse(topics).account_details[0].stream_detail.flatMap((one: any) => one.consumer_detail) as { name: string; num_pending: number; num_ack_pending: number }[]
  return [['payments', payments.length], ['refunds', refunds.length]].filter(([, count]) => count).map(([app, count]) => `${app} still has ${count} messages to send`)
    .concat(workers.filter(one => one.num_pending + one.num_ack_pending > 0).map(one => `${one.name} still has ${one.num_pending + one.num_ack_pending} messages before it`))
}
