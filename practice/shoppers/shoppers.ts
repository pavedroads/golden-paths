// Plays people in three cafés, through public addresses only. Somebody starts it by hand, and Ctrl+C stops it.
//   node shoppers.ts --at http://merchant-app.production.pavedroads.localhost:7080 --minutes 15 --rate 1 --press-again 0.2
import { parseArgs } from 'node:util'
import { Cafe } from './src/cafe.ts'
import { Calls } from './src/calls.ts'
import { play } from './src/play.ts'
import { soFar, summary } from './src/summary.ts'

const NAMES = ['Corner Café (invented)', 'Harbour Café (invented)', 'Station Café (invented)']
/** It is one small machine, and a café has no more customers than this. */
const MOST_A_SECOND = 1

const { values } = parseArgs({ options: { at: { type: 'string' }, minutes: { type: 'string', default: '10' }, rate: { type: 'string', default: '1' }, 'press-again': { type: 'string', default: '0.2' } } })
const minutes = Number(values.minutes), rate = Number(values.rate), pressAgain = Number(values['press-again'])
const wrong = !URL.canParse(values.at ?? '') ? 'Say where merchant-app is: --at http://merchant-app.production.pavedroads.localhost:7080'
  : !(minutes > 0) ? '--minutes is how long it plays, such as 15.'
  : !(rate > 0 && rate <= MOST_A_SECOND) ? `--rate is payments in a second, ${MOST_A_SECOND} at most.`
  : !(pressAgain >= 0 && pressAgain <= 1) ? '--press-again is the share of people who press twice when they give money back, from 0 to 1.' : undefined
if (wrong) {
  console.error(wrong)
  process.exit(2)
}

const hand = new AbortController(), calls = new Calls(), start = Date.now(), MINUTE = 60_000
process.once('SIGINT', () => hand.abort()).once('SIGTERM', () => hand.abort())
try {
  const cafes = await Promise.all(NAMES.map(name => Cafe.signUp(calls, new URL(values.at!).origin, name)))
  console.log(`Playing customers of ${cafes.length} invented cafés at ${new URL(values.at!).host} for ${minutes === 1 ? '1 minute' : `${minutes} minutes`}. Ctrl+C stops it.`)
  const eachMinute = setInterval(() => {
    const minute = Math.round((Date.now() - start) / MINUTE)
    if (minute < minutes) console.log(soFar(calls.counts, minute, minutes))
  }, MINUTE)
  const played = await play(cafes, { rate, time: minutes * MINUTE, pressAgain }, hand.signal).finally(() => clearInterval(eachMinute))
  console.log(`${hand.signal.aborted ? 'Stopped by hand: ' : ''}${summary(played, calls.counts, (Date.now() - start) / 1000)}`)
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
