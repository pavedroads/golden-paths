// Makes a finished app from the answers. Pave does this for `pave app create` and `pave app add`; by hand:
//   node start/make.js /tmp/refunds name=refunds owner=checkout "purpose=Gives a customer their money back" tier=critical data=confidential type=api language=node
// The same answers give the same files, letter for letter.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { parse } from 'yaml'

/** The words in our files, and the answer that takes the place of each. @type {Record<string, string>} */
const WORDS = { 'starter-app': 'name', 'starter-team': 'owner', 'Purpose of the app': 'purpose', 'starter-tier': 'tier', 'starter-data': 'data', 'starter-type': 'component' }
const NOT_TAKEN = ['node_modules', 'build', 'target', 'types']

/** @param {string} folder @param {string[]} [without] @returns {[string, string][]} */
const read = (folder, without = []) => readdirSync(folder, { withFileTypes: true, recursive: true })
  .filter(file => file.isFile())
  .map(file => relative(folder, join(file.parentPath, file.name)))
  .filter(path => !without.includes(path.split('/')[0]))
  .sort()
  .map(path => [path, readFileSync(join(folder, path), 'utf8')])

/** @param {string} path @param {string} text @param {Record<string, string>} answers */
const fill = (path, text, answers) => text.replace(new RegExp(Object.keys(WORDS).join('|'), 'g'), word => {
  const answer = answers[WORDS[word]]
  // In YAML a sentence with a colon, a quote or a # needs quotes around it.
  return word === 'Purpose of the app' && path.endsWith('.yaml') && !/^[A-Za-z][\w ,.;()/'’-]*$/.test(answer) ? JSON.stringify(answer) : answer
})

/** Every file of a new app. @param {Record<string, string>} answers */
export function make({ language, type, ...answers }, start = import.meta.dirname) {
  const files = new Map([...read(join(start, language), NOT_TAKEN), ...read(join(start, language, 'types', type))])
  return new Map([...files].map(([path, text]) => [path, fill(path, text, { ...answers, component: type })]))
}

/** @param {string} name */
const classOf = name => name.replace(/(^|-)(.)/g, (_, dash, letter) => letter.toUpperCase())

/** The files and the lines of app.yaml that one more component needs. @param {Record<string, string>} what */
export function add({ language, type, component, name }, start = import.meta.dirname) {
  // job.ts becomes payout-file.ts. In Java the class Job and its test JobTest become PayoutFile and PayoutFileTest.
  const inPath = new RegExp(`(^|/)${type}(?=[./])`), inJava = new RegExp(`\\b${classOf(type)}(?=(Test)?\\b)`, 'g')
  const files = new Map(read(join(start, language, 'types', type)).map(([path, text]) => path.endsWith('.java')
    ? [path.replace(inJava, classOf(component)), fill(path, text.replace(inJava, classOf(component)), { name, component })]
    : [path.replace(inPath, `$1${component}`), fill(path, text, { name, component })]))
  const app = parse(files.get('app.yaml') ?? '')
  for (const path of ['app.yaml', 'README.md']) files.delete(path)          // the app has its own
  return { files, component: app.components[component], resources: app.resources ?? {} }
}

if (import.meta.main) {
  const [folder, ...answers] = process.argv.slice(2)
  for (const [path, text] of make(Object.fromEntries(answers.map(answer => answer.split(/=(.*)/s))))) {
    mkdirSync(dirname(join(folder, path)), { recursive: true })
    writeFileSync(join(folder, path), text)
  }
}
