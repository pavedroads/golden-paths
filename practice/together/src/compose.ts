// All containers in one piece, as Docker Compose reads them. The same five files and the same keys always give the same text.
import type { KeyObject } from 'node:crypto'
import { partsOf, type App, type Part } from './apps.ts'
import { SET } from './docker.ts'
import { doorsOf, ENVIRONMENT } from './doors.ts'
import { addressOf, storesOf } from './stores.ts'

/** What is made up for this one run. */
export type Secrets = { word: string; privateKey: KeyObject; publicKey: KeyObject; secretOf: (app: string, name: string) => string }

/** In production everything that answers or listens has two copies. COPIES=2 does that here too. A job has one. */
const COPIES = Number(process.env.COPIES ?? 1)
const copiesOf = ({ component, full }: Part) => component.type === 'job' ? [full] : Array.from({ length: COPIES }, (_, n) => n ? `${full}-${n + 1}` : full)

const upper = (name: string) => name.toUpperCase().replaceAll('-', '_')
/** Like a cell: no root, no rights, a disk that can't be written, little memory. */
const CLOSED = { user: '65532:65532', read_only: true, cap_drop: ['ALL'], security_opt: ['no-new-privileges'], tmpfs: ['/tmp:size=16m'] }

export function composeOf(apps: App[], partnerPort: (name: string) => number, secrets: Secrets): string {
  const parts = partsOf(apps), keys = JSON.stringify({ keys: [{ ...secrets.publicKey.export({ format: 'jwk' }), kid: 'together', alg: 'RS256', use: 'sig' }] })
  const programs = parts.map(({ app, name, component, full }) => ({ app: app.name, component: name, full, calls: appsIn(component.calls), environment: ENVIRONMENT, namespace: `dp-pavedroads-${app.name}-${ENVIRONMENT}-00000000` }))
  const waitFor = parts.filter(({ component }) => component.type !== 'job').flatMap(copiesOf)

  const services = {
    ...storesOf(apps, secrets.word),
    cluster: {
      image: `${SET}-cluster`, pull_policy: 'never', container_name: `${SET}-cluster`, mem_limit: '96m', restart: 'unless-stopped', ...CLOSED,
      ports: ['127.0.0.1::8080'], volumes: ['passes:/run/passes'],
      environment: { CLUSTER: JSON.stringify({ key: secrets.privateKey.export({ type: 'pkcs8', format: 'pem' }), programs, waitFor, doors: doorsOf(apps) }) }
    },
    // The program that plays the partners in the clusters too. Its books lie in its own container, so a restart changes nothing.
    partners: {
      image: `${SET}-partners`, pull_policy: 'never', container_name: `${SET}-partners`, mem_limit: '96m', restart: 'unless-stopped', user: '65532:65532', cap_drop: ['ALL'], security_opt: ['no-new-privileges'],
      environment: { ENDPOINTS_URL: 'http://cluster:8081/', DOOR: 'cluster:8080', BOOKS: '/tmp/books.jsonl', DOWN: '/tmp/down' }
    },
    ...Object.fromEntries(parts.flatMap(part => copiesOf(part).map(copy => [copy, serviceOf(part, copy)])))
  }

  function serviceOf(part: Part, copy: string) {
    const { app, name, component, full } = part, called = appsIn(component.calls), isJob = component.type === 'job'
    return {
      image: `${SET}-${app.name}`, pull_policy: 'never', command: [name], ...CLOSED, mem_limit: component.type === 'api' || component.type === 'web' ? '128m' : '96m',
      ...(isJob ? { profiles: ['jobs'] } : { container_name: `${SET}-${copy}`, restart: 'unless-stopped', networks: { default: { aliases: [full] } } }),
      environment: environmentOf(part),
      ...(called.length ? { volumes: [{ type: 'volume', source: 'passes', target: '/run/passes', read_only: true, volume: { subpath: full, nocopy: true } }] } : {}),
      depends_on: { cluster: { condition: 'service_started' }, topics: { condition: 'service_completed_successfully' }, postgres: { condition: 'service_healthy' } }
    }
  }

  /** The words that the cell maker writes for a component. A missing line in app.yaml is a missing word here too. */
  function environmentOf(part: Part): Record<string, string> {
    const { app, component } = part
    return {
      ...Object.fromEntries(Object.entries(component.settings ?? {}).map(([name, value]) => [name, String(value)])),
      ...Object.fromEntries((component.calls ?? []).map(called => called.startsWith('partner/')
        ? [`${upper(called.slice(8))}_URL`, `http://partners:${partnerPort(called.slice(8))}`] : [`${upper(called)}_URL`, `http://${called}-api:8080`])),
      ...Object.fromEntries((component.uses ?? []).map(used => [`${upper(used)}_URL`, addressOf(part, used, secrets.word)])),
      ...Object.fromEntries((component.secrets ?? []).map(name => [name, secrets.secretOf(app.name, name)])),
      ...(appsIn(component.openTo).length ? { CALLER_KEYS: keys } : {})
    }
  }

  // Compose reads a dollar as the begin of a variable. Two of them are one.
  return JSON.stringify({ name: SET, services, volumes: { passes: {} } }, null, 2).replaceAll('$', () => '$$')
}

/** Apps of ours, and not partners, people or agents. */
const appsIn = (names: string[] | Record<string, unknown> = []) => (Array.isArray(names) ? names : Object.keys(names)).filter(name => !name.includes('/') && !['public', 'agents', 'staff'].includes(name))
