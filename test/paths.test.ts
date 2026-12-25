// The three paths: their files against the contract, and their practice run against a `pave` that answers what we want to see.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { checkFile } from '@pavedroads/specs'
import { parse } from 'yaml'

const folder = mkdtempSync(join(tmpdir(), 'golden-paths-walk-'))
after(() => rmSync(folder, { recursive: true, force: true }))

/** A run record: what happened, and at which minute after nine. */
const record = (...steps: [number, string][]) => {
  const at = (minute: number) => new Date(Date.UTC(2027, 0, 4, 9) + minute * 60_000).toISOString()
  const yes = steps.find(([, what]) => what === 'yes')
  return { record: 'R-1042', state: 'done', asked: { at: at(steps[0][0]) }, agreed: yes ? [{ at: at(yes[0]) }] : [], entries: steps.map(([minute, what]) => ({ at: at(minute), what })) }
}
const healthy = { name: 'practice-2027-01', runs: { places: [{ environment: 'development', healthy: true }] } }

/** Walks a path with a `pave` that gives these answers, by the first two words of the command. A number ends it with that exit code. */
function walk(path: string, app: string, answers: Record<string, object | number | string>, ...more: string[]) {
  const pave = join(folder, `pave-${path}`), log = join(folder, `${path}.log`)
  writeFileSync(log, '')
  writeFileSync(pave, `#!/usr/bin/env node
const { appendFileSync } = require('node:fs'), words = process.argv.slice(2), answer = ${JSON.stringify(answers)}[words.slice(0, 2).join(' ')]
appendFileSync(${JSON.stringify(log)}, words.join(' ') + '\\n')
if (typeof answer === 'number') { console.error(JSON.stringify({ message: 'GitHub gives no answer.' }, null, 2)); process.exit(answer) }
if (answer === 'never') setTimeout(() => {}, 60_000)
else console.log(typeof answer === 'string' ? answer : JSON.stringify(answer))
`)
  chmodSync(pave, 0o755)
  const ran = spawnSync(process.execPath, ['paths/walk.ts', path, app, ...more], { env: { ...process.env, PAVE: pave, PAVE_SECONDS: '2' }, encoding: 'utf8' })
  return { exit: ran.status, said: ran.stderr, result: ran.stdout ? JSON.parse(ran.stdout) : undefined, typed: readFileSync(log, 'utf8').trim().split('\n') }
}

const files = readdirSync('paths').filter(file => file.endsWith('.yaml'))
test('each path file says what the contract asks for', async () => {
  assert.equal(files.length, 3)
  for (const file of files) {
    const text = readFileSync(`paths/${file}`, 'utf8')
    assert.deepEqual((await checkFile(`paths/${file}`, text)).problems, [], file)
    assert.equal((await checkFile(`paths/${file}`, text.replace(/^undo: .*\n/m, ''))).ok, false, 'the check sees a path without a way back')
    assert.equal(parse(text).name, file.replace('.yaml', ''))
    assert.ok(readdirSync(parse(text).test).includes('walk.ts'))
  }
})

test('Leila has an idea', () => {
  const { exit, result, typed } = walk('start-an-app', 'practice-2027-01', { 'app create': record([0, 'asked'], [1, 'repository-ready'], [5, 'built'], [8, 'done']), 'app status': healthy, 'app retire': record([9, 'asked'], [10, 'done']) })
  assert.deepEqual([exit, result.kept, result.took, result.within], [0, true, 480, 600])
  assert.match(typed[0], /^app create practice-2027-01 --type api .*--wait --json$/)
  assert.match(typed.at(-1)!, /^app retire practice-2027-01/, 'and nothing of it stays')
})

test('A slow start', () => {
  const { exit, said, result } = walk('start-an-app', 'practice-2027-01', { 'app create': record([0, 'asked'], [1, 'repository-ready'], [12, 'built'], [14, 'done']), 'app status': healthy, 'app retire': record([15, 'asked'], [16, 'done']) })
  assert.deepEqual([exit, result.kept, result.slowest], [1, false, 'built'])
  assert.match(said, /BROKEN, took 14 min 0 s, the promise is 10 minutes\. Slowest: built/)
})

test('Refunds v1.1.0', () => {
  const live = { versions: [{ version: 'v1.1.0', share: 100 }] }, back = record([400, 'asked'], [401, 'done'])
  // Asked at 13:00, the yes at 14:00. The clock starts with the yes.
  assert.equal(walk('ship-a-change', 'practice-app', { 'release promote': record([240, 'asked'], [300, 'yes'], [355, 'done']), 'release list': live, 'release rollback': back }).result.kept, true)
  assert.match(walk('ship-a-change', 'practice-app', { 'release promote': record([240, 'asked'], [300, 'yes'], [365, 'done']), 'release list': live, 'release rollback': back }).said, /took 65 min 0 s, the promise is 1 hour/)
  assert.match(walk('ship-a-change', 'practice-app', { 'release promote': record([240, 'asked'], [300, 'yes'], [355, 'done']), 'release list': { versions: [{ share: 25 }] }, 'release rollback': back }).said, /the result is not there/)
  assert.match(walk('ship-a-change', 'practice-app', { 'release promote': record([240, 'asked'], [300, 'yes'], [355, 'done']), 'release list': live, 'release rollback': record([400, 'asked'], [407, 'done']) }).said, /the way back took 7 min 0 s, the promise is 5 minutes/)
})

test('The identity check', () => {
  const { result, typed } = walk('connect-a-partner', 'practice-app', { 'partner request': record([0, 'asked'], [180, 'yes'], [181, 'done']), 'app status': { name: 'practice-app' } })
  assert.equal(result.kept, true)
  assert.match(typed[0], /^partner request practice-partner --app practice-app --sends /)
})

test('The registry is down', () => {
  const { exit, result } = walk('start-an-app', 'practice-2027-01', { 'app create': 9 })
  assert.deepEqual([exit, result.kept, result.why], [1, false, 'pave app create ended with 9: GitHub gives no answer.'], 'it counts against the path')
})

test('a plan is no run, and nobody practises on an app that people need', () => {
  const plan = walk('start-an-app', 'practice-2027-01', { 'app create': { would: ['repository pavedroads/product-api-practice-2027-01'] } }, '--plan')
  assert.deepEqual([plan.exit, plan.result.kept, plan.typed.length], [0, undefined, 1])
  const real = walk('ship-a-change', 'refunds', {})
  assert.deepEqual([real.exit, real.typed], [1, ['']], 'pave was never asked')
  assert.match(real.said, /refunds is no practice app/)
})

test('whatever pave says, the night gets a line with a reason', () => {
  const cases: [object | string, RegExp][] = [['never', /gave no answer within 0 min 2 s/], ['<html>', /not JSON/], ['', /not JSON/], ['null', /without a record/], [{ record: 'R-1' }, /without a record/], [{ ...record([0, 'asked']), entries: [] }, /without a record/]]
  for (const [answer, why] of cases) {
    const { exit, result } = walk('start-an-app', 'practice-2027-01', { 'app create': answer })
    assert.deepEqual([exit, result.kept], [1, false])
    assert.match(result.why, why)
  }
  const { exit, result } = walk('start-an-app', 'practice-2027-01', { 'app create': record([0, 'asked'], [8, 'done']), 'app status': 'null' })
  assert.deepEqual([exit, result.kept], [1, false], 'and also when the look at the result finds nonsense')
})
