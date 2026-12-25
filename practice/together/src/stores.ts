// One PostgreSQL with a database for each app, one NATS with every topic, and one SeaweedFS. In the clusters each app has its own.
// The logins and their rights are those of our types: one login for each component, and it reaches only what its app.yaml names.
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { partsOf, type App, type Part } from './apps.ts'
import { SET } from './docker.ts'

const ROOT = `${import.meta.dirname}/../../..`
const newest: Record<string, string> = Object.values<any>(parse(readFileSync(`${ROOT}/versions.yaml`, 'utf8'))).at(-1)
const textOf = (type: string) => readFileSync(`${ROOT}/types/${type}-${newest[type]}.yaml`, 'utf8')
/** The image that stands in our newest type. A cluster fetches it from the store inside, and this from GitHub: the digest is the same. */
const imageOf = (type: string, image: string) => `ghcr.io/${new RegExp(`pavedroads/images/${image}\\S+`).exec(textOf(type))![0]}`
const POSTGRES = imageOf('database', 'postgres')
const NATS = imageOf('topic', 'nats[:@]')
const NATS_BOX = imageOf('topic', 'nats-box')
const SEAWEED = imageOf('files', 'seaweedfs')
/** How often a worker gets a message before NATS gives up on it. */
const TRIES = Number(/max_deliver\\":(\d+)/.exec(textOf('topic'))![1])

const users = (apps: App[], type: string) => partsOf(apps).filter(({ app, component }) => component.uses?.some(name => app.resources[name].type === type))
const topicsOf = (apps: App[]) => apps.flatMap(app => Object.entries(app.resources).filter(([, { type }]) => type === 'topic').map(([topic]) => topic))

/** The address of one resource, for the one component that uses it. */
export function addressOf({ app, full }: Part, resource: string, word: string): string {
  switch (app.resources[resource].type) {
    case 'database': return `postgresql://${full}:${word}@postgres:5432/${app.name}?sslmode=disable&uselibpqcompat=true&options=-c%20role%3D${app.name}`
    case 'topic': return `nats://${full}:${word}@nats:4222`
    case 'files': return `http://${full}:${word}@files:8333/files`
  }
}

/** `word` is the one made-up password of this run. */
export const storesOf = (apps: App[], word: string) => ({
  postgres: {
    image: POSTGRES, container_name: `${SET}-postgres`, mem_limit: '256m', restart: 'unless-stopped', environment: { SQL: sqlOf(apps, word), PGPASSWORD: word },
    entrypoint: ['sh', '-c', `set -eu
export PGDATA=/var/lib/postgresql/together
if [ ! -s "$PGDATA/PG_VERSION" ]; then
  initdb --username=postgres --auth-local=reject --auth-host=scram-sha-256 --encoding=UTF8 --locale=C.UTF-8 --no-instructions > /dev/null
  echo 'host all all all scram-sha-256' >> "$PGDATA/pg_hba.conf"
  printf '%s\\n' "$SQL" | postgres --single -D "$PGDATA" postgres > /dev/null
fi
exec postgres -c listen_addresses='*' -c unix_socket_directories= -c shared_buffers=48MB -c max_connections=100 -c idle_in_transaction_session_timeout=60s -c lock_timeout=10s`],
    healthcheck: { test: ['CMD', 'pg_isready', '--host', '127.0.0.1', '--quiet'], interval: '1s', retries: 60 }
  },
  nats: {
    image: NATS, container_name: `${SET}-nats`, mem_limit: '64m', restart: 'unless-stopped', environment: { CONFIG: natsOf(apps, word) },
    entrypoint: ['sh', '-c', `printf '%s' "$CONFIG" > /tmp/nats.conf && exec nats-server --config /tmp/nats.conf`],
    healthcheck: { test: ['CMD', 'wget', '-q', '-O-', 'http://127.0.0.1:8222/healthz?js-enabled-only=true'], interval: '1s', retries: 60 }
  },
  // Makes the streams and a place for each worker, then ends.
  topics: {
    image: NATS_BOX, container_name: `${SET}-topics`, mem_limit: '64m', environment: { WORD: word, HOME: '/tmp' }, depends_on: { nats: { condition: 'service_healthy' } },
    entrypoint: ['sh', '-c', topicsScript(apps)]
  },
  // As many places as the disk has (0). SeaweedFS takes some for its own notes after a few minutes, and the first payout file still needs one.
  files: {
    image: SEAWEED, container_name: `${SET}-files`, mem_limit: '256m', restart: 'unless-stopped', environment: { LOGINS: JSON.stringify(loginsOf(apps, word)), GOMEMLIMIT: '180MiB' },
    entrypoint: ['sh', '-c', `printf '%s' "$LOGINS" > /tmp/s3.json
( until echo 's3.bucket.create -name files' | weed shell > /dev/null 2>&1; do sleep 1; done ) &
exec weed -logtostderr=true server -dir=/data -ip=127.0.0.1 -ip.bind=0.0.0.0 -volume.max=0 -master.volumeSizeLimitMB=64 -filer -s3 -s3.port=8333 -s3.config=/tmp/s3.json`]
  }
})

/** Every table belongs to the role of its app, and no app can enter the database of another. */
const sqlOf = (apps: App[], word: string) => [
  ...apps.flatMap(({ name }) => [`CREATE ROLE "${name}";`, `CREATE DATABASE "${name}" OWNER "${name}";`, `REVOKE CONNECT ON DATABASE "${name}" FROM PUBLIC;`]),
  ...users(apps, 'database').map(({ app, full }) => `CREATE ROLE "${full}" LOGIN INHERIT IN ROLE "${app.name}" CONNECTION LIMIT 20 PASSWORD '${word}';`),
  `ALTER ROLE postgres PASSWORD '${word}';`
].join('\n')

function natsOf(apps: App[], word: string): string {
  const may = ({ app, component, full }: Part) => component.uses!.filter(name => app.resources[name].type === 'topic').flatMap(topic => [
    topic, '$JS.API.INFO', `$JS.API.STREAM.INFO.${topic}`,
    ...(component.type === 'worker' ? [`$JS.API.CONSUMER.INFO.${topic}.${full}`, `$JS.API.CONSUMER.MSG.NEXT.${topic}.${full}`, `$JS.ACK.${topic}.${full}.>`, `$JS.ACK.*.*.${topic}.${full}.>`] : [])
  ])
  return JSON.stringify({
    listen: '0.0.0.0:4222', http: '0.0.0.0:8222', jetstream: { store_dir: '/data', max_memory_store: 16 << 20, max_file_store: 1 << 30 },
    authorization: { users: [{ user: 'setup', password: word }, ...users(apps, 'topic').map(part => ({ user: part.full, password: word, permissions: { publish: { allow: may(part) }, subscribe: { allow: ['_INBOX.>'] } } }))] }
  })
}

function topicsScript(apps: App[]): string {
  const ask = (what: string, body: object) => `ask '$JS.API.${what}' '${JSON.stringify(body)}'`
  const streams = topicsOf(apps).map(topic => ask(`STREAM.CREATE.${topic}`, { name: topic, subjects: [topic], retention: 'limits', storage: 'file', num_replicas: 1, duplicate_window: 120e9 }))
  const places = users(apps, 'topic').filter(({ component }) => component.type === 'worker').flatMap(({ app, component, full }) => component.uses!.filter(name => app.resources[name].type === 'topic')
    .map(topic => ask(`CONSUMER.CREATE.${topic}.${full}`, { stream_name: topic, config: { durable_name: full, name: full, deliver_policy: 'new', ack_policy: 'explicit', ack_wait: 30e9, max_deliver: TRIES, max_ack_pending: 100, replay_policy: 'instant' } })))
  return ['set -eu', `ask() { answer=$(nats --server nats://nats:4222 --user setup --password "$WORD" req --raw "$1" "$2"); echo "$answer" | jq -e '.error == null' > /dev/null || { echo "$1: $answer"; exit 1; }; }`, ...streams, ...places].join('\n')
}

const loginsOf = (apps: App[], word: string) => ({
  identities: [
    { name: 'setup', credentials: [{ accessKey: 'setup', secretKey: word }], actions: ['Admin'] },
    ...users(apps, 'files').map(({ full }) => ({ name: full, credentials: [{ accessKey: full, secretKey: word }], actions: ['Read:files', 'Write:files', 'List:files', 'Tagging:files'] }))
  ]
})
