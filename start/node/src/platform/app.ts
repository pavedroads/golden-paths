// What app.yaml says. The file lies in the image, so the program and the platform read the same words.
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'

type Component = { type: string; openTo?: string[] | Record<string, string[]>; calls?: string[]; uses?: string[] }
type App = { name: string; purpose: string; owner: string; components: Record<string, Component>; resources?: Record<string, { type: string }> }

export const app: App = parse(readFileSync(`${import.meta.dirname}/../../app.yaml`, 'utf8'))
export const component = process.argv[2] ?? 'none'
