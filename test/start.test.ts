// Makes an app of each type from the starter code, and tries it the way a team and the shared build do.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, test } from 'node:test'
import { parse } from 'yaml'
import { make, type Answers } from '../start/make.js'

const folder = mkdtempSync(join(tmpdir(), 'golden-paths-'))
after(() => rmSync(folder, { recursive: true }))

const answers = (type: Answers['type'], more: Partial<Answers> = {}): Answers =>
  ({ name: 'refunds', owner: 'checkout', purpose: "Gives a customer's money back: quickly", tier: 'critical', data: 'confidential', type, language: 'node', ...more })

/** Writes the files of an app into a folder of its own. The packages are the ones of the starter, so nothing is fetched. */
function write(name: string, files: Map<string, string>): string {
  const place = join(folder, name)
  for (const [path, text] of files) {
    mkdirSync(dirname(join(place, path)), { recursive: true })
    writeFileSync(join(place, path), text)
  }
  symlinkSync(resolve('start/node/node_modules'), join(place, 'node_modules'))
  return place
}
const types = readdirSync('start/node/types') as Answers['type'][]

for (const type of types) {
  test(`Leila changes nothing (${type})`, () => {
    const files = make(answers(type))
    assert.deepEqual([...make(answers(type))], [...files], 'the same answers give the same files')
    for (const [path, text] of files) assert.doesNotMatch(text, /starter-|Purpose of the app/, path)
    for (const path of ['app.yaml', 'Dockerfile', '.github/CODEOWNERS', '.github/workflows/ci.yml', 'docs/run.md', 'docs/when-it-fails.md', `openspec/specs/${type}/spec.md`, 'AGENTS.md', 'README.md', 'LICENSE'])
      assert.ok(files.has(path), `${path} is missing`)
    assert.equal(files.get('.github/workflows/ci.yml')!.trimEnd().split('\n').length, 13)
    assert.match(files.get('Dockerfile')!, /^FROM ghcr\.io\/pavedroads\/images\/node-26:\d{4}\.\d\d\.\d\d@sha256:[0-9a-f]{64}\nCOPY build\/app \/app\/\nENTRYPOINT \["\/nodejs\/bin\/node", "\/app\/src\/main\.ts"\]\n$/)
    const app = parse(files.get('app.yaml')!)
    assert.deepEqual([app.name, app.owner, app.purpose, app.tier, app.data], ['refunds', 'checkout', "Gives a customer's money back: quickly", 'critical', 'confidential'])
    assert.equal(app.components[type].type, type)

    const place = write(type, files)
    execFileSync('npm', ['test'], { cwd: place, stdio: 'pipe' })
    execFileSync('npm', ['run', 'build'], { cwd: place, stdio: 'pipe' })
    assert.ok(readdirSync(join(place, 'build/app')).includes('src'))
  })

  test(`What must refunds do? (${type})`, () => {
    const files = make(answers(type))
    const tests = [...files].filter(([path]) => path.startsWith('tests/')).map(([, text]) => text).join('\n')
    const scenarios = [...files.get(`openspec/specs/${type}/spec.md`)!.matchAll(/^#### Scenario: (.+)$/gm)].map(found => found[1])
    assert.ok(scenarios.length > 0)
    for (const scenario of scenarios) assert.ok(tests.includes(`test('${scenario}'`), `no test plays "${scenario}"`)
  })
}
