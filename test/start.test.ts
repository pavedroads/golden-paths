// Makes an app of each type from the starter code, and tries it the way a team and the shared build do.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import { add, make, type Answers } from '../start/make.js'
import { answers, npm, write } from './tools.ts'

const TYPES = readdirSync('start/node/types') as Answers['type'][]
const scenarios = (spec: string) => [...spec.matchAll(/^#### Scenario: (.+)$/gm)].map(found => found[1])

for (const type of TYPES) {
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

    const place = write(files)
    assert.match(npm(place, 'test'), /^ℹ fail 0$/m)
    npm(place, 'run', 'build')
    assert.ok(readdirSync(join(place, 'build/app')).includes('src'))
  })

  test(`What must refunds do? (${type})`, () => {
    const files = make(answers(type))
    const tests = [...files].filter(([path]) => path.startsWith('tests/')).map(([, text]) => text).join('\n')
    const names = scenarios(files.get(`openspec/specs/${type}/spec.md`)!)
    assert.ok(names.length > 0)
    for (const name of names) assert.ok(tests.includes(`test('${name}'`), `no test plays "${name}"`)
  })
}

// The first thing a new engineer types. It has to work as it stands there.
const FIRST_CHANGE: Record<string, (files: Map<string, string>, code: string) => void> = {
  api: (files, code) => files.set('src/api.ts', files.get('src/api.ts')!.replace("  'GET /'", `  ${code}  'GET /'`)),
  web: (files, code) => files.set('src/web.ts', files.get('src/web.ts')!.replace('<p>${app.purpose}</p>\n', found => `${found}${code}`)),
  job: (files, code) => files.set('src/job.ts', files.get('src/job.ts')!.replace('[day])\n', found => `${found}${code}`)),
  worker: files => files.set('src/worker.ts', files.get('src/worker.ts')!.replace('{ id: string }', '{ id: string; by?: string }')
    .replace("'insert into work (id) values ($1)', [message.id]", "'insert into work (id, asked_by) values ($1, $2)', [message.id, message.by]"))
}
for (const type of TYPES) test(`the first change in the README works (${type})`, () => {
  const files = make(answers(type)), readme = files.get('README.md')!
  const block = (language: string, words = '') => [...readme.matchAll(/^ *```(\w+)\n([^]*?)\n *```$/gm)].filter(([, name, text]) => name === language && text.includes(words)).map(([, , text]) => text.replace(/^ {3}/gm, '') + '\n')
  const append = (path: string, text: string) => files.set(path, `${files.get(path) ?? ''}\n${text}`)
  const [requirement] = block('md'), [played] = block('ts', 'test('), [step] = block('sql'), code = [...block('ts'), ...block('html')].find(text => !text.includes('test('))
  append(`openspec/specs/${type}/spec.md`, requirement)
  append(`tests/${type}.test.ts`, played)
  if (step) files.set(/`(tables\/[^`]+\.sql)`/.exec(readme)![1], step)
  assert.throws(() => npm(write(files), 'test'), 'the test fails before the code is there')
  FIRST_CHANGE[type](files, code ?? '')
  assert.match(npm(write(files), 'test'), new RegExp(`^✔ ${scenarios(requirement)[0]}`, 'm'))
  assert.ok(played.includes(`test('${scenarios(requirement)[0]}'`), 'the test has the name of the scenario')
})

test('Marta adds a job', () => {
  const files = make(answers('api', { name: 'payouts', owner: 'settlement' }))
  const more = add({ name: 'payouts', language: 'node', type: 'job', component: 'payout-file' })
  assert.deepEqual([...more.files.keys()], ['openspec/specs/payout-file/spec.md', 'src/payout-file.ts', 'tables/0001-days.sql', 'tables/test-data.sql', 'tests/payout-file.test.ts'])
  assert.deepEqual([more.component.type, more.component.uses, Object.keys(more.resources)], ['job', ['db'], ['db']])
  for (const text of more.files.values()) assert.doesNotMatch(text, /starter-/)
  // Both stand in one repository and one image, and all their tests pass together.
  assert.match(npm(write(new Map([...files, ...more.files])), 'test'), /^✔ Started twice[^]*^✔ Somebody asks what it is|^✔ Somebody asks what it is[^]*^✔ Started twice/m)
})
