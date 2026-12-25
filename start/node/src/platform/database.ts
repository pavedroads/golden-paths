// The database of this app: a few connections, the steps that make the tables, and work that is done once.
// The platform gives DB_URL to each component that has `uses: [db]` in app.yaml.
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { print } from './lines.ts'
import { beforeStop } from './stop.ts'
import { trace } from './traces.ts'

export type Query = (sql: string, values?: unknown[]) => Promise<Record<string, any>[]>
let pool: pg.Pool | undefined

function open(): pg.Pool {
  if (pool) return pool
  if (!process.env.DB_URL) throw new Error('This component has no database. Write `uses: [db]` at it in app.yaml, and `db` under resources.')
  // A component may hold 20 connections. During a release two versions with two copies each share them, so one copy takes 5.
  pool = new pg.Pool({ connectionString: process.env.DB_URL, max: 5, connectionTimeoutMillis: 5000 })
  pool.on('error', () => print('the database closed a quiet connection'))
  beforeStop(() => pool!.end())
  return pool
}

const ask = (on: pg.Pool | pg.PoolClient): Query => (sql, values) => trace(sql.slice(0, 60), 'calls', async () => (await on.query(sql, values)).rows)

/** query('select id from refunds where state = $1', ['asked']). A value never stands in the text itself. */
export const query: Query = (sql, values) => ask(open())(sql, values)

/** Everything inside happens, or nothing of it. */
export async function together<T>(work: (query: Query) => Promise<T>): Promise<T> {
  const connection = await open().connect()
  let failed = true
  try {
    await connection.query('begin')
    const result = await work(ask(connection))
    await connection.query('commit')
    failed = false
    return result
  } finally {
    connection.release(failed)       // a connection that failed is closed, and PostgreSQL takes back what it had begun
  }
}

/** Runs each new file in tables/ once, in the order of their numbers, however many copies start at the same moment. */
export async function makeTables(folder = `${import.meta.dirname}/../../tables`): Promise<void> {
  if (!process.env.DB_URL) return
  const steps = readdirSync(folder).filter(file => /^\d{4}-.+\.sql$/.test(file)).sort()
  await together(async query => {
    await query('set local lock_timeout = 0')
    await query('select pg_advisory_xact_lock(1)')          // the other copies wait here until the first one is done
    await query("set local lock_timeout = '10s'")           // a step that would hold up the running version for longer fails instead
    await query('create table if not exists steps (name text primary key, made timestamptz not null default now())')
    await query('create table if not exists done (key text primary key, at timestamptz not null default now())')
    const made = (await query('select name from steps')).map(step => step.name)
    for (const step of steps.filter(step => !made.includes(step))) {
      await query(readFileSync(`${folder}/${step}`, 'utf8'))
      await query('insert into steps (name) values ($1)', [step])
      print('made a step in the database', { step })
    }
  })
}

/** Does the work behind a key once, also when it is asked twice. The note that it is done stands or falls together with the work. */
export const once = (key: string, work: (query: Query) => Promise<void>): Promise<boolean> => together(async query => {
  const first = await query('insert into done (key) values ($1) on conflict do nothing returning key', [key])
  if (first.length > 0) await work(query)
  return first.length > 0
})
