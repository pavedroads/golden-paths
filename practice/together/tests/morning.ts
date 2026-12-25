// What the clock starts in production: the payouts at half past two, and the check at six.
import { setTimeout as wait } from 'node:timers/promises'
import { job } from '../src/run.ts'
import { differences, readBooks, type Books } from './books.ts'

/** Payments and refunds go on for some seconds after the last customer. This waits until all books tell the same story, or says which do not. */
export async function untilQuiet(seconds: number): Promise<Books> {
  for (const end = Date.now() + seconds * 1000; ; await wait(1000)) {
    const books = await readBooks(), wrong = differences(books)
    if (wrong.length === 0) return books
    if (Date.now() > end) throw new Error(`After ${seconds} s the books differ in ${wrong.length} places:\n${wrong.slice(0, 20).join('\n')}`)
  }
}

/** Runs a job, and gives its number at the end and what it said. */
export async function morning(app: string, name: string): Promise<{ code: number; said: string[] }> {
  const { code, out } = await job(app, name)
  return { code, said: out.split('\n').filter(line => line.startsWith('{')).map(line => JSON.parse(line).event) }
}

export const pounds = (pence: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100)
