// What src/platform/ promises to the rest of the app.
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { callerOf, mayDo, openByMistake, Refused, whoCalls } from '../src/platform/callers.ts'
import { print } from '../src/platform/lines.ts'
import { setting } from '../src/platform/settings.ts'

test('a line hides every field that could be about a person', t => {
  const log = t.mock.method(console, 'log', () => {})
  print('paid', { count: 1, ...{ customer: 'an invented name', account: '00-00-00' } })
  const line = JSON.parse(log.mock.calls[0].arguments[0])
  assert.equal(line.count, 1)
  assert.equal(line.hidden, 2)
  assert.ok(!JSON.stringify(line).includes('invented'))
})

test('a setting that is missing stops the program and says where to write it', () => {
  assert.throws(() => setting('NOBODY_WROTE_THIS'), /NOBODY_WROTE_THIS is missing. Write it in app.yaml/)
})

test('each step in tables/ suits the version before it', () => {
  const steps = readdirSync('tables').filter(file => /^\d{4}-.+\.sql$/.test(file))
  for (const step of steps) {
    const sql = readFileSync(`tables/${step}`, 'utf8')
    if (/^-- Nobody uses this since v\d+\.\d+\.\d+/.test(sql)) continue          // a person looked, and says so in the first line
    assert.equal(breaks(sql), undefined, `${step} breaks the version before, which still runs beside this one. Add first, and take away one release later. Then the first line is: -- Nobody uses this since v1.4.0`)
  }
})

/** The first statement that the version before may trip over. It reads the words and knows nothing about the code: tables/README.md says what it can't see. */
function breaks(sql: string): string | undefined {
  let plain = sql.replace(/--.*$|\/\*[^]*?\*\//gm, ' ').replace(/'(?:[^']|'')*'/g, "''").toLowerCase().replace(/\s+/g, ' ')
  while (/\([^()]*\)/.test(plain)) plain = plain.replace(/\([^()]*\)/g, ' ')
  const made = [...plain.matchAll(/create table (?:if not exists )?([\w."]+)/g)].map(found => found[1])
  return plain.split(';').map(one => one.trim()).find(statement => {
    const [, altered, indexed] = /^alter table (?:if exists )?(?:only )?([\w."]+)|^create unique index .*?\bon (?:only )?([\w."]+)/.exec(statement) ?? []
    if (made.includes(altered ?? indexed)) return false          // nobody uses it yet
    if (!altered) return /^(truncate|create unique index)\b|^drop (?!index|function|trigger|policy)|^alter .*\brename\b/.test(statement)
    return statement.replace(/^alter table (if exists )?(only )?\S+ /, '').split(',').map(part => part.trim()).some(part =>
      /^(rename|drop (?!constraint)|alter .*( type |set not null)|add (constraint|unique|primary|foreign|check|exclude))/.test(part) || (/^add .*not null/.test(part) && !/ (default|generated) /.test(`${part} `)))
  })
}

test('the check of the steps sees what the version before would trip over', () => {
  for (const bad of ['drop table work', 'alter table work drop at', 'ALTER TABLE work DROP COLUMN IF EXISTS at', 'alter table work add column by text not null', 'alter table work add a text default 1, add b numeric(10, 2) not null',
    'alter table work alter id type bigint', 'alter table work alter column id set data type bigint', 'alter table work alter id set not null', 'alter table work rename id to number', 'alter table work add unique (id)',
    'truncate work', 'create unique index one on work (id)', 'drop schema public cascade', 'create table new (id text); drop view old', 'alter type state rename value 1 to 2']) assert.ok(breaks(`-- a step\n${bad};`), bad)
  for (const good of ['create table new (id text primary key, at timestamptz not null); alter table new add unique (id); create unique index two on new (id)', "alter table work add column by text not null default 'drop table'", 'alter table work add column by text',
    'alter table work alter by drop not null', 'alter table work drop constraint one', 'create index two on work (id)', 'revoke update, delete, truncate on payments from current_user', '-- drop table work']) assert.equal(breaks(`${good};`), undefined, good)
})

// A pass as the cluster signs it, for a caller called merchant-app.
const cluster = generateKeyPairSync('rsa', { modulusLength: 2048 }), stranger = generateKeyPairSync('rsa', { modulusLength: 2048 })
const keys = JSON.stringify({ keys: [{ ...cluster.publicKey.export({ format: 'jwk' }), kid: 'one' }] })
const inAnHour = Math.floor(Date.now() / 1000) + 3600
const from = (name: string, namespace = 'dp-pavedroads-merchant-app-production-0a1b2c3d') => ({ namespace, serviceaccount: { name } })
function pass(more: object = {}, key = cluster.privateKey): string {
  const says = { aud: ['starter-app'], exp: inAnHour, 'kubernetes.io': from('merchant-app.web'), ...more }
  const text = [{ alg: 'RS256', kid: 'one' }, says].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.')
  return `Bearer ${text}.${sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`
}
const says = (status: number, words: RegExp) => (error: unknown) => error instanceof Refused && error.status === status && words.test(error.message)

test('a good pass gives the name of the calling app, and no pass gives public', () => {
  assert.equal(callerOf(pass(), keys), 'merchant-app')
  assert.equal(callerOf(pass({ 'kubernetes.io': from('merchant-app-pr-41.web.next') }), keys), 'merchant-app')
  assert.equal(callerOf(undefined, keys), 'public')
})

test('a pass for another app, an old one, one from a stranger and nonsense are refused', () => {
  for (const [why, bad] of Object.entries({
    'for another app': pass({ aud: ['another-app'] }), 'an old one': pass({ exp: inAnHour - 7200 }), 'signed by a stranger': pass({}, stranger.privateKey),
    'not from a cell of ours': pass({ 'kubernetes.io': from('merchant-app.web', 'kube-system') }), nonsense: 'Bearer nonsense'
  })) assert.throws(() => callerOf(bad, keys), says(401, /not good for starter-app/), why)
  assert.throws(() => callerOf(pass(), ''), says(401, /not good/), 'without the keys of the cluster')
})

test('an agent from outside gets in with a key that the app knows, and with no other', async () => {
  const agentOf = (key: string) => key === 'a-key-of-ours' && 'biz-1', agents = { agents: ['read'] }
  assert.deepEqual(await whoCalls({ authorization: 'Bearer a-key-of-ours' }, agentOf, agents, keys), { caller: 'agents', agent: 'biz-1' })
  await assert.rejects(whoCalls({ authorization: 'Bearer anything' }, agentOf, agents, keys), says(401, /This key is not good for starter-app/))
  await assert.rejects(whoCalls({ authorization: 'Bearer a-key-of-ours' }, agentOf, { public: ['read'] }, keys), says(401, /not good/))
  assert.equal((await whoCalls({}, agentOf, agents, keys)).caller, 'public')
  assert.match(openByMistake(undefined, agents)!, /nobody looks at their keys/)
  assert.equal(openByMistake(agentOf, agents), undefined)
})

test('a person of ours comes in through the sign-in, and does what every group in app.yaml may do', async () => {
  const person = { 'x-pavedroads-person': 'invented.person' }, open = { 'team/settlement': ['read', 'pay'], staff: ['read'] }
  assert.deepEqual(await whoCalls(person, undefined, open, keys), { caller: 'staff', person: 'invented.person' })
  assert.equal((await whoCalls(person, undefined, { public: ['read'] }, keys)).caller, 'public', 'where nobody of ours is let in, the header says nothing')
  mayDo('staff', 'read', open)
  assert.throws(() => mayDo('staff', 'pay', open), says(403, /staff may not "pay"/))
  assert.match(openByMistake(undefined, { staff: ['read'], 'merchant-app': ['read'] })!, /to our own people and to apps/)
})

test('a caller does only what stands behind its name in app.yaml', () => {
  mayDo('some-app', 'ask', { 'some-app': ['ask'] })
  assert.throws(() => mayDo('some-app', 'read', { 'some-app': ['ask'] }), says(403, /some-app may not "read".*openTo: \{some-app: \[read\]\}/))
  assert.throws(() => mayDo('another-app', 'ask', { 'some-app': ['ask'] }), says(403, /another-app may not "ask"/))
  assert.throws(() => mayDo('public', 'ask', {}), (error: Error) => says(403, /came without a pass/)(error) && !error.message.includes('openTo'))
  mayDo('starter-app', 'anything', {})          // another component of this app
})
