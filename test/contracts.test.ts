// Our own files against the contracts of `company-specs`: what Pave and the clusters read from here, and what a team gets.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkFile } from '@pavedroads/specs'
import { make, type Answers } from '../start/make.js'
import { answers } from './tools.ts'

const problems = async (path: string, text: string) => (await checkFile(path, text)).problems

test('versions.yaml says what the contract asks for', async () => {
  const text = readFileSync('versions.yaml', 'utf8')
  assert.deepEqual(await problems('platform-archetypes/versions.yaml', text), [])
  assert.notDeepEqual(await problems('platform-archetypes/versions.yaml', text.replace('api: 3.1.0', 'api: three')), [])
})

test('the app.yaml of every starter passes the check that its pull requests will meet', async () => {
  for (const language of ['node', 'java'] as const) for (const type of readdirSync(`start/${language}/types`) as Answers['type'][]) {
    assert.deepEqual(await problems('app.yaml', make(answers(type, { language })).get('app.yaml')!), [], `${language} ${type}`)
  }
})

test('the practice cells are cell files, once a digest is put in', async () => {
  for (const file of readdirSync('practice/cells', { recursive: true, encoding: 'utf8' }).filter(name => name.endsWith('.yaml'))) {
    assert.deepEqual(await problems(file, readFileSync(`practice/cells/${file}`, 'utf8').replace('DIGEST', 'a'.repeat(64))), [], file)
  }
})

test('somebody who types the lines of our README from the top gets an app', () => {
  const lines = readFileSync('README.md', 'utf8').match(/^## Try it\n[\s\S]*?```sh\n([\s\S]*?)```/m)![1].split('\n')
  assert.equal(lines[0], 'npm ci', 'make.js reads YAML with one of our packages, so in a fresh clone it can not start before this line')
  assert.match(lines[1], /^node start\/make\.js /)
})
