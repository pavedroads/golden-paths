// What the tests of the starter code share: a made app in a folder, a program that runs like in a cell, and real servers in Docker.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { after } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { jetstreamManager } from '@nats-io/jetstream'
import { connect } from '@nats-io/transport-node'
import type { Answers } from '../start/make.js'

const folder = mkdtempSync(join(tmpdir(), 'golden-paths-'))

/** What is cleared away after the tests. The last one that was named goes first, so a connection ends before its server does. */
const endings: (() => unknown)[] = []
export const atEnd = (work: () => unknown): void => { endings.unshift(work) }
after(async () => { for (const end of endings) await end() })
atEnd(() => rmSync(folder, { recursive: true, force: true }))

export const answers = (type: Answers['type'], more: Partial<Answers> = {}): Answers =>
  ({ name: 'refunds', owner: 'checkout', purpose: "Gives a customer's money back: quickly", tier: 'critical', data: 'confidential', type, language: 'node', ...more })

type Language = Answers['language']

/** Writes the files of an app into a folder of its own. The packages are the ones of the starter, so nothing is fetched. */
export function write(files: Map<string, string>): string {
  const place = mkdtempSync(join(folder, 'app-'))
  for (const [path, text] of files) {
    mkdirSync(dirname(join(place, path)), { recursive: true })
    writeFileSync(join(place, path), text)
  }
  if (files.has('package.json')) symlinkSync(resolve('start/node/node_modules'), join(place, 'node_modules'))
  return place
}

/** Java 25 and Maven, or a sentence that says what is missing. */
const jdk = process.env.JAVA_HOME_25_X64 ?? process.env.JAVA_HOME ?? ''
export const noJava = spawnSync(join(jdk, 'bin/java'), ['-version']).stderr?.toString().includes('version "25') && !spawnSync('mvn', ['-v']).error ? false : 'This computer has no Java 25 (JAVA_HOME) or no Maven.'

// Node runs no tests inside a test, and says that all went well. So the app's own tests must not know where they run.
const { NODE_TEST_CONTEXT, ...elsewhere } = process.env
/** What the shared build does with an app: its tests, then everything the image needs into build/. The answer is what it printed. */
export async function build(place: string, language: Language, tests = true): Promise<string> {
  const commands = language === 'java' ? [`mvn --batch-mode --no-transfer-progress ${tests ? 'verify' : 'package -Dmaven.test.skip=true'}`] : [...tests ? ['npm test'] : [], 'npm run build']
  const work = spawn('bash', ['-euc', commands.join('\n')], { cwd: place, env: { ...elsewhere, ...language === 'java' ? { JAVA_HOME: jdk } : {} }, stdio: ['ignore', 'pipe', 'pipe'] })
  let said = ''
  for (const output of [work.stdout, work.stderr]) output.on('data', part => { said += part })
  const [code] = await once(work, 'close')
  if (code !== 0) throw new Error(`${commands.join(', then ')} failed:\n${said.split('\n').slice(-60).join('\n')}`)
  return said
}

export type Program = Awaited<ReturnType<typeof run>>
/** Starts a component from the folder that lies in the image as /app, the way the cluster does. It ends with the test. */
export async function run(t: { after: (work: () => unknown) => void }, place: string, component: string, environment: Record<string, string> = {}) {
  const [command, ...words] = existsSync(join(place, 'app.jar')) ? [join(jdk, 'bin/java'), '-XX:MaxRAMPercentage=60', '-jar', 'app.jar'] : [process.execPath, 'src/main.ts']
  const program = spawn(command, [...words, component], { cwd: place, env: { PATH: process.env.PATH, PORT: '0', CALLBACK_PORT: '0', LISTEN_ON: '127.0.0.1', ...environment }, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => program.kill('SIGKILL'))
  const lines: Record<string, any>[] = []
  createInterface(program.stdout).on('line', line => lines.push(JSON.parse(line)))
  const ended = once(program, 'exit').then(([code]) => code as number)
  const until = async (what: string, look: () => boolean, seconds = 20) => {
    for (const end = Date.now() + seconds * 1000; !look(); await wait(20)) if (Date.now() > end) throw new Error(`${component}: not seen in ${seconds} s: ${what}\n${lines.map(line => JSON.stringify(line)).join('\n')}`)
  }
  const line = (event: string) => until(event, () => lines.some(one => one.event === event))
  const address = (door = 0) => `http://127.0.0.1:${lines.filter(one => one.event === 'ready')[door].port}`
  // Ctrl+C in a terminal can bring both signals. A program stops once.
  const stop = () => { program.kill('SIGTERM'); program.kill('SIGINT') }
  return { lines, ended, line, until, address, stop, kill: () => program.kill('SIGKILL') }
}

/** A server in Docker on a free port of this computer. It goes with the test. */
export async function server(image: string, port: number, environment: Record<string, string>, command: string[] = [], files: Record<string, string> = {}): Promise<string> {
  const name = `golden-paths-test-${randomBytes(4).toString('hex')}`
  const place = mkdtempSync(join(folder, 'server-'))
  for (const [file, text] of Object.entries(files)) writeFileSync(join(place, file), text)
  atEnd(() => execFileSync('docker', ['rm', '--force', name], { stdio: 'ignore' }))
  execFileSync('docker', ['run', '--detach', '--name', name, '--memory', '512m', '--publish', `127.0.0.1::${port}`,
    ...Object.entries(environment).flatMap(([key, value]) => ['--env', `${key}=${value}`]), ...Object.keys(files).flatMap(file => ['--volume', `${join(place, file)}:/files/${file}:ro`]), image, ...command], { stdio: 'pipe' })
  return execFileSync('docker', ['port', name, String(port)]).toString().trim().split('\n')[0]
}

/** The image that stands in our type. In a cluster it comes from the store there, here from GitHub's: the digest is the same. */
const imageOf = (type: string, line: RegExp) => line.exec(readFileSync(`types/${type}.yaml`, 'utf8'))![1].replace('store.pavedroads.internal/', 'ghcr.io/')

/** An empty PostgreSQL, from the image that stands in our type. */
export async function postgres(): Promise<string> {
  const address = await server(imageOf('database-1.6.2', /imageName: (\S+)/), 5432, {}, ['bash', '/files/start.sh'], {
    'start.sh': "initdb -D /tmp/db -U app --auth=trust > /dev/null && echo 'host all all all trust' >> /tmp/db/pg_hba.conf && exec postgres -D /tmp/db -c 'listen_addresses=*' -c fsync=off -c lock_timeout=10s\n"
  })
  return `postgresql://app:none@${address}/postgres`
}

/** A topic with one place for each worker, and for each user only what our type allows it. Without another word it is the newest type. */
export async function topic(name: string, sender: string, workers: string[], type = 'topic-1.3.0') {
  const may = (user: string, more: string[] = []) => ({ user, password: 'none', permissions: { publish: { allow: [name, '$JS.API.INFO', `$JS.API.STREAM.INFO.${name}`, ...more] }, subscribe: { allow: ['_INBOX.>'] } } })
  const users = [{ user: 'setup', password: 'none' }, may(sender), ...workers.map(worker => may(worker, [`$JS.API.CONSUMER.INFO.${name}.${worker}`, `$JS.API.CONSUMER.MSG.NEXT.${name}.${worker}`, `$JS.ACK.${name}.${worker}.>`, `$JS.ACK.*.*.${name}.${worker}.>`]))]
  const address = await server(imageOf(type, /image: (\S+\/nats[:@]\S+)/), 4222, {}, ['--config', '/files/nats.conf'], { 'nats.conf': JSON.stringify({ listen: '0.0.0.0:4222', jetstream: { store_dir: '/tmp/data' }, authorization: { users } }) })
  const setup = await connect({ servers: address, user: 'setup', pass: 'none', waitOnFirstConnect: true })
  atEnd(() => setup.close())
  const manager = await jetstreamManager(setup)
  await manager.streams.add({ name, subjects: [name], duplicate_window: 120e9 })
  await manager.streams.add({ name: 'put-aside', subjects: ['MAX_DELIVERIES', ...type === 'topic-1.2.0' ? [] : ['MSG_TERMINATED']].map(end => `$JS.EVENT.ADVISORY.CONSUMER.${end}.${name}.*`) })
  const max_deliver = Number(/max_deliver\\":(\d+)/.exec(readFileSync(`types/${type}.yaml`, 'utf8'))![1])
  for (const worker of workers) await manager.consumers.add(name, { durable_name: worker, ack_policy: 'explicit', deliver_policy: 'new', ack_wait: 30e9, max_deliver })
  /** How many messages were given up. NATS counts one a moment after the worker gave it back, so this looks again until as many are there as the test wants. */
  const putAside = async (wanted: number): Promise<number> => {
    for (const end = Date.now() + 10_000; ; await wait(50)) {
      const { messages } = (await manager.streams.info('put-aside')).state
      if (messages >= wanted || Date.now() > end) return messages
    }
  }
  return { of: (user: string) => `nats://${user}:none@${address}`, putAside }
}
