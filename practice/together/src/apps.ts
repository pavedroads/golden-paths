// What the five apps say about themselves. Everything that starts here follows from their app.yaml, as it does in the clusters.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'
import { fetchMain } from './fetch.ts'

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
const isOwn = (name: string) => !!OWN && existsSync(`${OWN}/${name}/app.yaml`)

/** An app that lies in APPS is taken from there, and every other one from `main` on GitHub. Says in one line which is which. */
export async function fetchApps(): Promise<string> {
  const own = NAMES.filter(isOwn), fetched = NAMES.filter(name => !isOwn(name))
  if (OWN && own.length === 0) throw new Error(`There is none of the five apps in ${OWN}. Each one lies there in a folder with its own name, such as ${OWN}/refunds.`)
  await Promise.all(fetched.map(name => fetchMain(name, `${FETCHED}/${name}`)))
  const unfinished = readApps().filter(({ name, components }) => fetched.includes(name) && Object.keys(components).length === 1).map(({ name }) => name)
  if (unfinished.length) throw new Error(`On main there is only the starter code of ${unfinished.join(' and ')} so far, with one component. If you have a copy that does more, put it into a folder as <folder>/${unfinished[0]}, and start with: APPS=<folder> npm run up`)
  return [fetched.length ? `From main on GitHub: ${fetched.join(', ')}.` : '', own.length ? `From ${OWN}: ${own.join(', ')}.` : ''].filter(Boolean).join(' ')
}

export const readApps = (): App[] => NAMES.map(name => {
  const folder = `${isOwn(name) ? OWN : FETCHED}/${name}`, { components, resources = {} } = parse(readFileSync(`${folder}/app.yaml`, 'utf8'))
  return { name, folder, components, resources }
})

/** Each component once: ledger/api, ledger/daily-check, … */
export const partsOf = (apps: App[]) => apps.flatMap(app => Object.entries(app.components).map(([name, component]) => ({ app, name, component, full: `${app.name}-${name}` })))
export type Part = ReturnType<typeof partsOf>[number]
