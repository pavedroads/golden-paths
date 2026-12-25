// What the five apps say about themselves. Everything that starts here follows from their app.yaml, as it does in the clusters.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'
import { fetchMain, fileOnMain } from './fetch.ts'

export type Component = {
  type: 'api' | 'web' | 'worker' | 'job'
  openTo?: string[] | Record<string, string[]>
  calls?: string[]
  uses?: string[]
  settings?: Record<string, string | number>
  secrets?: string[]
}
export type App = { name: string; folder: string; components: Record<string, Component>; resources: Record<string, { type: 'database' | 'topic' | 'files' }> }

export const NAMES = ['ledger', 'payments', 'refunds', 'payouts', 'merchant-app']

/** What comes from GitHub lies here. Git ignores this folder, and each start fills it anew. */
const FETCHED = resolve(import.meta.dirname, '../apps')
/** Your own copies, for whoever changes an app just now. */
const OWN = process.env.APPS && resolve(process.env.APPS)

/** Which app lies in which folder. Its app.yaml says who it is, and not the folder: a clone is called like the repository, or like you want. */
export function copiesIn(place: string): Map<string, string> {
  const copies = new Map<string, string>()
  for (const folder of (existsSync(place) ? readdirSync(place) : []).map(name => `${place}/${name}`).filter(folder => existsSync(`${folder}/app.yaml`))) {
    const { name } = parse(readFileSync(`${folder}/app.yaml`, 'utf8'))
    if (!NAMES.includes(name)) continue
    if (copies.has(name)) throw new Error(`${copies.get(name)} and ${folder} are both ${name}. Leave only one of them in ${place}.`)
    copies.set(name, folder)
  }
  return copies
}
const own = () => OWN ? copiesIn(OWN) : new Map<string, string>()

/** What the repository of an app is called: the name of today, then the one from before. `org` has the only list. For a minute after a new name there, GitHub knows only the old one.
 *  Only a repository that is called after the app counts, whatever a line says it was. What we find here gets started, so nobody guesses between two. */
export function repositoryOf(app: string, list: Record<string, unknown>): string[] {
  const [today, ...more] = Object.keys(list).filter(repository => repository.replace(/^app-(api|web|worker|job|custom)-/, '') === app)
  if (!today) throw new Error(`The list of our repositories (repositories.yaml in org) has none for ${app}.`)
  if (more.length) throw new Error(`The list of our repositories (repositories.yaml in org) has two for ${app}: ${[today, ...more].join(' and ')}. An app has only one.`)
  return (list[today] as { was?: unknown } | null)?.was === app ? [today, app] : [today]
}

/** An app that lies in APPS is taken from there, and every other one from `main` on GitHub. Says in one line which is which. */
export async function fetchApps(): Promise<string> {
  const copies = own(), fetched = NAMES.filter(name => !copies.has(name))
  if (OWN && copies.size === 0) throw new Error(`There is none of the five apps in ${OWN}. Each one lies there in a folder of its own, such as ${OWN}/refunds, with its app.yaml.`)
  const list = fetched.length ? parse(await fileOnMain('org', 'repositories.yaml')) : {}
  await Promise.all(fetched.map(name => fetchMain(repositoryOf(name, list), `${FETCHED}/${name}`)))
  const unfinished = readApps().filter(({ name, components }) => fetched.includes(name) && Object.keys(components).length === 1).map(({ name }) => name)
  if (unfinished.length) throw new Error(`On main there is only the starter code of ${unfinished.join(' and ')} so far, with one component. If you have a copy that does more, put it into a folder as <folder>/${unfinished[0]}, and start with: APPS=<folder> npm run up`)
  return [fetched.length ? `From main on GitHub: ${fetched.join(', ')}.` : '', copies.size ? `From ${OWN}: ${NAMES.filter(name => copies.has(name)).join(', ')}.` : ''].filter(Boolean).join(' ')
}

export function readApps(): App[] {
  const copies = own()
  return NAMES.map(name => {
    const folder = copies.get(name) ?? `${FETCHED}/${name}`, { components, resources = {} } = parse(readFileSync(`${folder}/app.yaml`, 'utf8'))
    return { name, folder, components, resources }
  })
}

/** Each component once: ledger/api, ledger/daily-check, … */
export const partsOf = (apps: App[]) => apps.flatMap(app => Object.entries(app.components).map(([name, component]) => ({ app, name, component, full: `${app.name}-${name}` })))
export type Part = ReturnType<typeof partsOf>[number]
