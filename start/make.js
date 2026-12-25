// Makes a finished app from the answers. Pave does this for `pave app create` and `pave app add`; by hand:
//   node start/make.js /tmp/refunds name=refunds owner=checkout "purpose=Gives a customer their money back" tier=critical data=confidential type=api language=node
// The same answers give the same files, letter for letter.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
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
  const [folder, ...words] = process.argv.slice(2), answers = Object.fromEntries(words.map(word => word.split(/=(.*)/s)))
  /** @param {string[]} problems */
  const stop = problems => { if (problems.length > 0) { console.error(problems.join('\n')); process.exit(3) } }
  const needed = ['name', 'owner', 'purpose', 'tier', 'data', 'type', 'language'], languages = readdirSync(import.meta.dirname, { withFileTypes: true }).filter(file => file.isDirectory()).map(file => file.name)
  stop([
    ...folder ? [] : ['Where shall the app go? Name a folder first: node start/make.js /tmp/refunds name=refunds ...'],
    ...needed.filter(word => !answers[word]).map(word => `${word} is missing. Write ${word}=...`),
    ...Object.keys(answers).filter(word => !needed.includes(word)).map(word => `There is no word ${word}. We know: ${needed.join(', ')}`)
  ])
  const types = languages.includes(answers.language) ? readdirSync(join(import.meta.dirname, answers.language, 'types')) : []
  stop(types.length === 0 ? [`There is no starter code in ${answers.language}. We have: ${languages.join(', ')}`] : types.includes(answers.type) ? [] : [`There is no ${answers.type} in ${answers.language}. We have: ${types.join(', ')}`])
  stop(existsSync(folder) && readdirSync(folder).length > 0 ? [`${folder} is not empty, and nothing in it shall be lost. Name a new folder.`] : [])
  const files = make(answers), { checkFile } = await import('@pavedroads/specs')          // not above: Pave uses make and add without it
  stop((await checkFile('app.yaml', files.get('app.yaml') ?? '')).problems.map(problem => `app.yaml, line ${problem.line}: ${problem.message}`))
  for (const [path, text] of files) {
    mkdirSync(dirname(join(folder, path)), { recursive: true })
    writeFileSync(join(folder, path), text)
  }
}
