// Starts everything, runs a job, and takes everything away.
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { fetchApps, NAMES, readApps } from './apps.ts'
import { composeOf } from './compose.ts'
import { docker, must, runs, SET, type Ended } from './docker.ts'
import { ENVIRONMENT } from './doors.ts'
import { makeImages } from './images.ts'

const STATE = `${tmpdir()}/${SET}`, COMPOSE = `${STATE}/compose.json`          // holds the made-up passwords of this run, so it is for this person only
const compose = (...args: string[]) => ['compose', '--project-name', SET, ...(existsSync(COMPOSE) ? ['--file', COMPOSE] : []), ...args]

/** A free port, and the addresses of everybody behind it. */
export type Place = { port: number; addressOf: (host: string) => string }

/** `say` hears where each app comes from. */
export async function up(say: (line: string) => void = () => {}): Promise<Place> {
  say(await fetchApps())
  const apps = readApps()
  await down()
  const { partnerPort } = await makeImages(apps)
  const word = randomBytes(18).toString('hex'), made = new Map<string, string>()
  const secretOf = (app: string, name: string) => made.get(`${app}/${name}`) ?? made.set(`${app}/${name}`, randomBytes(18).toString('hex')).get(`${app}/${name}`)!
  mkdirSync(STATE, { recursive: true, mode: 0o700 })
  writeFileSync(COMPOSE, composeOf(apps, partnerPort, { word, secretOf, ...generateKeyPairSync('rsa', { modulusLength: 2048 }) }), { mode: 0o600 })
  await must('docker', compose('up', '--detach', '--quiet-pull'))
  return ready()
}

/** Where a running one answers. */
export async function place(): Promise<Place> {
  const port = Number((await docker('port', `${SET}-cluster`, '8080/tcp')).split('\n')[0].split(':').at(-1))
  return { port, addressOf: host => `http://${host}.${ENVIRONMENT}.pavedroads.localhost:${port}` }
}

/** Waits until each component says at /ready that its database answers. */
export async function ready(seconds = 90): Promise<Place> {
  const found = await place()
  let waiting = ['everybody']
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(250)) {
    waiting = await fetch(`http://127.0.0.1:${found.port}/`).then(async answer => (await answer.json()).waiting, () => ['cluster'])
    if (waiting.length === 0) return found
  }
  throw new Error(`Still not ready after ${seconds} s: ${waiting.join(', ')}. Look with: docker logs ${SET}-${waiting[0]}`)
}

/** Runs a job to its end, as Pave does it in staging. Two at once are two containers. */
export const job = (app: string, name: string): Promise<Ended> => runs('docker', compose('run', '--rm', '--no-deps', '--use-aliases', '--no-TTY', '--quiet', `${app}-${name}`))

export async function down(): Promise<void> {
  await runs('docker', compose('--profile', 'jobs', 'down', '--volumes', '--remove-orphans', '--timeout', '5'))
  await runs('docker', ['image', 'rm', '--force', ...[...NAMES, 'cluster', 'partners'].map(name => `${SET}-${name}`)])
  rmSync(STATE, { recursive: true, force: true })
}
