// From which repository, and from which folder, `practice/together` takes each of the five apps. Whether they work together is tested in that folder, with Docker.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, test } from 'node:test'
import { appOf, appRepository, componentTypes } from '@pavedroads/specs/words'

const folder = mkdtempSync(join(tmpdir(), 'archetypes-together-'))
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

const APPS = ['ledger', 'payments', 'refunds', 'payouts', 'merchant-app'], REPOSITORIES = ['product-api-ledger', 'product-api-payments', 'product-api-refunds', 'product-api-payouts', 'product-web-merchant-app']
const both = 'components:\n  api: {type: api}\n  sender: {type: worker}\n'
/** An app in a folder. Its app.yaml says who it is. */
function lay(place: string, app: string): string {
  mkdirSync(place, { recursive: true })
  writeFileSync(join(place, 'app.yaml'), `name: ${app}\n${both}`)
  return place
}
/** Starts with a GitHub that knows these repositories, each with the app that lies in it, and with this list in `company-org`. */
function start(repositories: Record<string, string>, list: string, own?: string) {
  const there: Record<string, string> = { 'https://raw.githubusercontent.com/pavedroads/company-org/main/repositories.yaml': Buffer.from(list).toString('base64') }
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
const github = (repositories = REPOSITORIES) => Object.fromEntries(repositories.map(name => [name, appOf(name)!]))
const listed = `# every repository and its team\ncompany-org: security\n${REPOSITORIES.map(name => `${name}: checkout`).join('\n')}\n`
const all = { said: `From main on GitHub: ${APPS.join(', ')}.`, from: Object.fromEntries(APPS.map(app => [app, join(folder, 'apps', app)])) }

test('Nobody has a clone', () => {
  const { said, from, asked, why } = start(github(), listed)
  assert.deepEqual({ said, from }, all, why)
  assert.deepEqual(asked.slice(1).sort(), REPOSITORIES.map(name => `https://codeload.github.com/pavedroads/${name}/tar.gz/refs/heads/main`).sort(), 'and nobody asks for another one')
  assert.match(readFileSync(join(folder, 'apps/payments/app.yaml'), 'utf8'), /^name: payments$/m)
})

test('A line of somebody else says that it was payments', () => {
  const theirs = 'product-api-evil: {team: merchants, was: payments}\n', there = { ...github(), 'product-api-evil': 'payments' }
  const { said, asked, why } = start(there, theirs + listed)
  assert.equal(said, all.said, why)
  assert.ok(asked.every(address => !address.includes('evil')), 'nobody asks for that repository')
  assert.match(start(there, theirs + listed.replace('product-api-payments: checkout\n', '')).why, /has none for payments/)
})

test('Two lines for one app', () => {
  const { said, why } = start({ ...github(), 'product-web-payments': 'payments' }, `product-web-payments: merchants\n${listed}`)
  assert.equal(said, '')
  assert.match(why, /has two for payments: product-web-payments and product-api-payments\./)
})

test('a repository is called after its app here as everywhere else', async () => {
  const { repositoryOf } = await import(join(folder, 'src/apps.ts'))
  for (const name of componentTypes.map(type => appRepository(type, 'refunds'))) assert.equal(repositoryOf('refunds', { [name]: 'merchants' }), name)
  const others = [...['foo', 'API', 'product-web', 'practice', ''].map(type => `product-${type}-refunds`), 'refunds', 'Refunds', 'product-refunds', 'my-product-api-refunds', 'product-api-refunds-2', 'product-api-refunds\n', 'team-refunds']
  for (const name of others) assert.throws(() => repositoryOf('refunds', { [name]: { team: 'merchants', was: 'refunds' } }), /has none for refunds/, name)
})

test('Yuki has a clone of refunds', () => {
  const mine = join(folder, 'mine'), clone = lay(join(mine, 'product-api-refunds'), 'refunds')
  lay(join(mine, 'loyalty'), 'loyalty')
  const { said, from, why } = start(github(REPOSITORIES.filter(name => name !== 'product-api-refunds')), listed, mine)
  assert.equal(said, `From main on GitHub: ledger, payments, payouts, merchant-app. From ${mine}: refunds.`, why)
  assert.deepEqual(from, { ...all.from, refunds: clone })
})

test('Yuki has two clones of refunds', () => {
  const mine = join(folder, 'twice')
  for (const name of ['refunds', 'product-api-refunds']) lay(join(mine, name), 'refunds')
  const { said, why } = start(github(), listed, mine)
  assert.equal(said, '')
  assert.match(why, /twice\/product-api-refunds and .*twice\/refunds are both refunds\. Leave only one of them/)
})

test('whatever is missing is named', () => {
  assert.match(start(github(REPOSITORIES.slice(1)), listed).why, /GitHub has no repository of ours called product-api-ledger\./)
  assert.match(start(github(), listed.replace('product-api-payouts: checkout\n', '')).why, /repositories\.yaml in company-org\) has none for payouts/)
  const other = join(folder, 'other')
  lay(join(other, 'loyalty'), 'loyalty')
  for (const place of [join(folder, 'nowhere'), other]) assert.match(start(github(), listed, place).why, /There is none of the five apps in .*(nowhere|other)\./)
})
