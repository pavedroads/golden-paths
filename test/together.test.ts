// From which repository, and from which folder, `practice/together` takes each of the five apps. Whether they work together is tested in that folder, with Docker.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, test } from 'node:test'
import { appOf, appRepository, componentTypes } from '@pavedroads/specs/words'

const folder = mkdtempSync(join(tmpdir(), 'golden-paths-together-'))
after(() => rmSync(folder, { recursive: true, force: true }))
// A copy, so that the apps of whoever works here are left alone.
cpSync('practice/together/src', join(folder, 'src'), { recursive: true })
symlinkSync(resolve('node_modules'), join(folder, 'node_modules'))
writeFileSync(join(folder, 'start.ts'), `import { readFileSync } from 'node:fs'
const there = JSON.parse(readFileSync(process.argv[2], 'utf8')), asked: string[] = []
globalThis.fetch = async address => { asked.push(String(address)); return there[String(address)] ? new Response(Buffer.from(there[String(address)], 'base64')) : new Response('', { status: 404 }) }
const { fetchApps, readApps } = await import('./src/apps.ts')
console.log(JSON.stringify({ said: await fetchApps(), from: Object.fromEntries(readApps().map(app => [app.name, app.folder])), asked }))
`)

const OLD = ['ledger', 'payments', 'refunds', 'payouts', 'merchant-app'], NEW = ['app-api-ledger', 'app-api-payments', 'app-api-refunds', 'app-api-payouts', 'app-web-merchant-app']
const both = 'components:\n  api: {type: api}\n  sender: {type: worker}\n'
/** An app in a folder. Its app.yaml says who it is. */
function lay(place: string, app: string): string {
  mkdirSync(place, { recursive: true })
  writeFileSync(join(place, 'app.yaml'), `name: ${app}\n${both}`)
  return place
}
/** Starts with a GitHub that knows these repositories, each with the app that lies in it, and with this list in `org`. */
function start(repositories: Record<string, string>, list: string, own?: string) {
  const there: Record<string, string> = { 'https://raw.githubusercontent.com/pavedroads/org/main/repositories.yaml': Buffer.from(list).toString('base64') }
  for (const [repository, app] of Object.entries(repositories)) {
    const inside = lay(join(mkdtempSync(join(folder, 'github-')), `${repository}-main`), app)
    there[`https://codeload.github.com/pavedroads/${repository}/tar.gz/refs/heads/main`] = execFileSync('tar', ['-czf', '-', '-C', resolve(inside, '..'), `${repository}-main`]).toString('base64')
  }
  const file = join(mkdtempSync(join(folder, 'there-')), 'github.json')
  writeFileSync(file, JSON.stringify(there))
  const { APPS, ...elsewhere } = process.env
  const ran = spawnSync(process.execPath, [join(folder, 'start.ts'), file], { env: { ...elsewhere, ...own ? { APPS: own } : {} }, encoding: 'utf8' })
  return { why: ran.stderr, ...ran.status === 0 ? JSON.parse(ran.stdout) as { said: string, from: Record<string, string>, asked: string[] } : { said: '', from: {}, asked: [] } }
}
const github = (names: string[]) => Object.fromEntries(names.map((name, i) => [name, OLD[i]]))
const listed = `# every repository and its team\norg: security\n${OLD.map(app => `${app}: checkout`).join('\n')}\n`
const renamed = `org: security\n${NEW.map((name, i) => `${name}: {team: checkout, was: ${OLD[i]}}`).join('\n')}\n`
const all = { said: `From main on GitHub: ${OLD.join(', ')}.`, from: Object.fromEntries(OLD.map(app => [app, join(folder, 'apps', app)])) }

test('The minute before the new name', () => {
  const before = start(github(OLD), listed), minute = start(github(OLD), renamed), later = start(github(NEW), renamed)
  for (const { said, from, why } of [before, minute, later]) assert.deepEqual({ said, from }, all, why)
  assert.ok(minute.asked.includes('https://codeload.github.com/pavedroads/app-api-payments/tar.gz/refs/heads/main'), 'the name of today is asked first')
  assert.ok(later.asked.every(address => !address.includes('/payments/')), 'and then nobody asks for the old one, which somebody else could have by now')
  assert.match(readFileSync(join(folder, 'apps/payments/app.yaml'), 'utf8'), /^name: payments$/m)
})

test('A line of somebody else says that it was payments', () => {
  const theirs = 'app-api-evil: {team: merchants, was: payments}\n', there = { ...github(OLD), 'app-api-evil': 'payments' }
  for (const list of [theirs + listed, theirs + renamed]) {
    const { said, asked, why } = start(list.includes('app-api-payments') ? { ...github(NEW), 'app-api-evil': 'payments' } : there, list)
    assert.equal(said, all.said, why)
    assert.ok(asked.every(address => !address.includes('evil')), 'nobody asks for that repository')
  }
  assert.match(start(there, theirs + listed.replace('payments: checkout\n', '')).why, /has none for payments/)
})

test('Two lines for one app', () => {
  for (const [list, there] of [[`app-web-payments: merchants\n${listed}`, OLD], [`${renamed}app-web-payments: {team: merchants, was: payments}\n`, NEW]] as const) {
    const { said, why } = start({ ...github([...there]), 'app-web-payments': 'payments' }, list)
    assert.equal(said, '')
    assert.match(why, /has two for payments: (app-web-payments and payments|app-api-payments and app-web-payments)\./)
  }
})

test('a repository is called after its app here as everywhere else', async () => {
  const { repositoryOf } = await import(join(folder, 'src/apps.ts'))
  const forms = [...['api', 'web', 'worker', 'job', 'custom', 'foo', 'API', 'app-web', 'practice', ''].map(type => `app-${type}-refunds`), 'refunds', 'Refunds', 'app-refunds', 'my-app-api-refunds', 'app-api-refunds-2', 'app-api-refunds\n', 'team-refunds']
  for (const name of [...forms, ...componentTypes.map(type => appRepository(type, 'refunds'))]) {
    if (appOf(name) === 'refunds') assert.deepEqual(repositoryOf('refunds', { [name]: 'merchants' }), [name])
    else assert.throws(() => repositoryOf('refunds', { [name]: { team: 'merchants', was: 'refunds' } }), /has none for refunds/, name)
  }
})

test('Yuki has a clone of refunds', () => {
  const mine = join(folder, 'mine'), clone = lay(join(mine, 'app-api-refunds'), 'refunds')
  lay(join(mine, 'loyalty'), 'loyalty')
  const { said, from, why } = start(github(OLD.filter(app => app !== 'refunds')), listed, mine)
  assert.equal(said, `From main on GitHub: ledger, payments, payouts, merchant-app. From ${mine}: refunds.`, why)
  assert.deepEqual(from, { ...all.from, refunds: clone })
})

test('Yuki has two clones of refunds', () => {
  const mine = join(folder, 'twice')
  for (const name of ['refunds', 'app-api-refunds']) lay(join(mine, name), 'refunds')
  const { said, why } = start(github(OLD), listed, mine)
  assert.equal(said, '')
  assert.match(why, /twice\/app-api-refunds and .*twice\/refunds are both refunds\. Leave only one of them/)
})

test('whatever is missing is named', () => {
  assert.match(start(github(OLD.slice(1)), listed).why, /GitHub has no repository of ours called ledger\./)
  assert.match(start(github(OLD.slice(1)), renamed).why, /called app-api-ledger or ledger\./)
  assert.match(start(github(OLD), listed.replace('payouts: checkout\n', '')).why, /repositories\.yaml in org\) has none for payouts/)
  const other = join(folder, 'other')
  lay(join(other, 'loyalty'), 'loyalty')
  for (const place of [join(folder, 'nowhere'), other]) assert.match(start(github(OLD), listed, place).why, /There is none of the five apps in .*(nowhere|other)\./)
})
