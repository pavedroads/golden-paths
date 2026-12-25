// What a team gets, in both languages: makes apps from the starter code, and builds them the way the shared build does.
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { appRepository } from '@pavedroads/specs/words'
import { parse } from 'yaml'
import { add, make, type Answers } from '../start/make.js'
import { answers, build, noJava, write } from './tools.ts'

type Type = Answers['type']
type Language = Answers['language']
const DOCKERFILE = {
  node: /^FROM ghcr\.io\/pavedroads\/images\/node-26:\d{4}\.\d\d\.\d\d@sha256:[0-9a-f]{64}\nCOPY build\/app \/app\/\nENTRYPOINT \["\/nodejs\/bin\/node", "\/app\/src\/main\.ts"\]\n$/,
  java: /^FROM ghcr\.io\/pavedroads\/images\/java-25:\d{4}\.\d\d\.\d\d@sha256:[0-9a-f]{64}\nCOPY build\/app \/app\/\nENTRYPOINT \["\/usr\/bin\/java", "-XX:MaxRAMPercentage=60", "-jar", "\/app\/app\.jar"\]\n$/
}
const scenarios = (spec: string) => [...spec.matchAll(/^#### Scenario: (.+)$/gm)].map(found => found[1])
const plays = (files: Map<string, string>, scenario: string) => [...files].some(([path, text]) => path.startsWith('tests/') && (text.includes(`test('${scenario}'`) || text.includes(`@DisplayName("${scenario}")`)))
const testOf = { node: (type: string) => `tests/${type}.test.ts`, java: (type: string) => `tests/app/${type[0].toUpperCase()}${type.slice(1)}Test.java` }
const codeOf = { node: (type: string) => `src/${type}.ts`, java: (type: string) => `src/app/${type[0].toUpperCase()}${type.slice(1)}.java` }

export function playStarters(language: Language): void {
  test(`${language}: the page for 3 am explains the lines that the code prints, and no others`, () => {
    const files = make(answers('worker', { language })), page = files.get('docs/when-it-fails.md')!
    const code = [...files].filter(([path]) => path.startsWith('src/') && /\.(ts|java)$/.test(path)).map(([, text]) => text).join('\n')
    const explained = [...page.matchAll(/^ *\| (`.*?) \|/gm)].flatMap(([, first]) => first.split(', with')[0].split('`').filter((_, i) => i % 2 === 1))
    assert.ok(explained.length > 8)
    for (const line of explained) assert.match(code, new RegExp(`['"]${line}['"]`), `nothing prints "${line}"`)
    // Every line of src/platform/ that says that something is wrong.
    const platform = [...files].filter(([path]) => path.startsWith('src/platform/')).map(([, text]) => text).join('\n')
    const wrong = [...platform.matchAll(/print(Error)?\(([^,]+),(.*)/g)].filter(([, isError, , rest]) => isError || rest.includes('warning'))
      .flatMap(([, , event]) => [...event.matchAll(/['"]([^'"]+)['"]/g)].map(found => found[1]))
    assert.ok(wrong.length > 8)
    for (const line of wrong) assert.ok(explained.includes(line), `the page says nothing about "${line}"`)
  })

  const types = readdirSync(`start/${language}/types`) as Type[]
  const skip = language === 'java' && noJava

  for (const type of types) test(`${language}: the first files of an app with one ${type}`, () => {
    const files = make(answers(type, { language }))
    assert.deepEqual([...make(answers(type, { language }))], [...files], 'the same answers give the same files')
    for (const [path, text] of files) assert.doesNotMatch(text, /starter-|Purpose of the app/, path)
    for (const path of ['app.yaml', '.github/CODEOWNERS', 'docs/run.md', 'docs/when-it-fails.md', `openspec/specs/${type}/spec.md`, 'AGENTS.md', 'README.md', 'LICENSE', '.gitattributes']) assert.ok(files.has(path), `${path} is missing`)
    assert.equal(files.get('.github/workflows/ci.yml')!.trimEnd().split('\n').length, 13)
    assert.match(files.get('Dockerfile')!, DOCKERFILE[language])
    // Whoever is new has no `pave` yet, and the page needs it.
    assert.match(files.get('README.md')!, /\[`pave`\]\(https:\/\/github\.com\/pavedroads\/platform-pave\/blob\/main\/docs\/install\.md\)/)
    const app = parse(files.get('app.yaml')!)
    assert.deepEqual([app.name, app.owner, app.purpose, app.tier, app.data], ['refunds', 'checkout', "Gives a customer's money back: quickly", 'critical', 'confidential'])
    assert.equal(app.components[type].type, type)
  })

  test(`${language}: What must refunds do?`, () => {
    for (const type of types) {
      const files = make(answers(type, { language })), names = scenarios(files.get(`openspec/specs/${type}/spec.md`)!)
      assert.ok(names.length > 0)
      for (const name of names) assert.ok(plays(files, name), `${type}: no test plays "${name}"`)
    }
  })

  test(`${language}: Merchant-app calls an address that refunds does not have`, () => {
    for (const type of types) {
      const pages = [...make(answers(type, { language }))].filter(([path]) => path.startsWith('src/platform/')).flatMap(([, text]) => text.match(/https:\/\/github\.com\/pavedroads\/[^'"`]*/g) ?? [])
      assert.deepEqual(pages, [`https://github.com/pavedroads/${appRepository(type, 'refunds')}#readme`], type)
    }
  })

  test(`${language}: Leila changes nothing`, { skip }, () => forEach(types, async type => {
    const place = write(make(answers(type, { language })))
    assert.match(await build(place, language), GOOD)
    assert.ok(readdirSync(join(place, 'build/app')).includes('app.yaml'))
  }))

  test(`${language}: Marta adds a job`, { skip }, async () => {
    const files = make(answers('api', { language, name: 'payouts', owner: 'settlement' }))
    const more = add({ name: 'payouts', language, type: 'job', component: 'payout-file' })
    assert.deepEqual([...more.files.keys()], language === 'node'
      ? ['openspec/specs/payout-file/spec.md', 'src/payout-file.ts', 'tables/0001-days.sql', 'tables/test-data.sql', 'tests/payout-file.test.ts']
      : ['openspec/specs/payout-file/spec.md', 'src/app/PayoutFile.java', 'tables/0001-days.sql', 'tables/test-data.sql', 'tests/app/PayoutFileTest.java'])
    assert.deepEqual([more.component.type, more.component.uses, Object.keys(more.resources)], ['job', ['db'], ['db']])
    for (const text of more.files.values()) assert.doesNotMatch(text, /starter-|\bJob(Test)?\b/)
    // Both stand in one repository and one image, and all their tests pass together.
    assert.match(await build(write(new Map([...files, ...more.files])), language), language === 'node' ? /^✔ Started twice/m : /Tests run: 11, Failures: 0, Errors: 0/)
  })

  // The first thing a new engineer types. It has to work as it stands there.
  test(`${language}: the first change in each README works`, { skip }, () => forEach(types, async type => {
    const files = make(answers(type, { language })), readme = files.get('README.md')!
    const blocks = [...readme.matchAll(/^( *)```(\w+)\n([^]*?)\n *```$/gm)].map(([, space, name, text]) => ({ name, text: `${text.replaceAll(new RegExp(`^${space}`, 'gm'), '')}\n` }))
    const isTest = (text: string) => text.includes("test('") || text.includes('@Test')
    const requirement = blocks.find(one => one.name === 'md')!.text, played = blocks.find(one => isTest(one.text))!.text
    const code = blocks.find(one => ['ts', 'java', 'html'].includes(one.name) && !isTest(one.text))?.text ?? '', step = blocks.find(one => one.name === 'sql')?.text
    files.set(`openspec/specs/${type}/spec.md`, `${files.get(`openspec/specs/${type}/spec.md`)}\n${requirement}`)
    files.set(testOf[language](type), language === 'node' ? `${files.get(testOf.node(type))}\n${played}` : files.get(testOf.java(type))!.replace(/\n}\n$/, `\n\n${played}}\n`))
    if (step) files.set(/`(tables\/[^`]+\.sql)`/.exec(readme)![1], step)
    assert.ok(plays(files, scenarios(requirement)[0]), 'the test has the name of the scenario')
    // The new test fails, or the check of the types already says that the new test asks for something that is not there.
    await assert.rejects(build(write(files), language), new RegExp(`${scenarios(requirement)[0].replaceAll(' ', '.?')}|${testOf[language](type)}\\(\\d+,\\d+\\): error`, 'i'), 'it fails before the code is there')
    files.set(codeOf[language](type), CHANGE[language][type](files.get(codeOf[language](type))!, code))
    assert.match(await build(write(files), language), GOOD)
  }))
}

const GOOD = /^ℹ fail 0$|^\[INFO\] BUILD SUCCESS$/m
const forEach = async (types: Type[], work: (type: Type) => Promise<void>) => { await Promise.all(types.map(work)) }
const after = (line: RegExp) => (text: string, code: string) => { assert.match(text, line); return text.replace(line, found => `${found}${code}`) }
const CHANGE: Record<Language, Record<string, (text: string, code: string) => string>> = {
  node: {
    api: after(/^export const start.*\n/m), web: after(/^ *<p>\${app\.purpose}<\/p>\n/m), job: after(/^.*insert into days.*\n/m),
    worker: text => text.replace('{ id: string }', '{ id: string; by?: string }').replace("(component, id) values ($1, $2)', ['worker', message.id]", "(component, id, asked_by) values ($1, $2, $3)', ['worker', message.id, message.by]")
  },
  java: {
    api: after(/^ *Serve\.serve\(Map\.of\(\n/m), job: after(/^.*insert into days.*\n/m),
    worker: text => text.replace('(component, id) values (?, ?)", "worker", message.path("id").asString()', '(component, id, asked_by) values (?, ?, ?)", "worker", message.path("id").asString(), message.path("by").asString(null)')
  }
}
