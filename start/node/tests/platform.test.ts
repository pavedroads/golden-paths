// What src/platform/ promises to the rest of the app.
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { callerOf, mayDo, Refused } from '../src/platform/callers.ts'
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
    assert.doesNotMatch(sql, /\b(drop\s+(table|column|view)|rename|set\s+not\s+null|alter\s+column\s+\w+\s+(set\s+data\s+)?type)\b/i,
      `${step} takes away something that the version before still uses. Add first, and take away one release later. Then the first line is: -- Nobody uses this since v1.4.0`)
  }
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

test('an agent from outside has a key and no pass, and is only let in where app.yaml says agents', () => {
  assert.equal(callerOf('Bearer a-key-of-ours', keys, { agents: ['read'] }), 'agents')
  assert.throws(() => callerOf('Bearer a-key-of-ours', keys, { public: ['read'] }), says(401, /not good/))
})

test('a caller does only what stands behind its name in app.yaml', () => {
  mayDo('merchant-app', 'ask', { 'merchant-app': ['ask'] })
  assert.throws(() => mayDo('merchant-app', 'read', { 'merchant-app': ['ask'] }), says(403, /merchant-app may not "read".*openTo: \{merchant-app: \[read\]\}/))
  assert.throws(() => mayDo('payouts', 'ask', { 'merchant-app': ['ask'] }), says(403, /payouts may not "ask"/))
  assert.throws(() => mayDo('public', 'ask'), says(403, /public may not "ask"/))
})
