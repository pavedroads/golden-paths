// What can be seen in the files of the types without a cluster: names, versions, and that every default is safe.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parse } from 'yaml'

const files = readdirSync('types').map(name => ({ name, text: readFileSync(`types/${name}`, 'utf8') })).map(file => ({ ...file, type: parse(file.text) }))
const versions = parse(readFileSync('versions.yaml', 'utf8')) as Record<string, Record<string, string>>
const STEM: Record<string, string> = { api: 'answers', web: 'answers' }        // api and web are one type inside
const PROGRAMS = ['answers', 'worker', 'job', 'custom']

/** Everything in a file that starts a program, however deep it stands. */
const containers = (value: any): any[] => Array.isArray(value) ? value.flatMap(containers)
  : value && typeof value === 'object' ? [...(Array.isArray(value.containers) ? value.containers : []), ...Object.values(value).flatMap(containers)] : []
const pods = (value: any): any[] => Array.isArray(value) ? value.flatMap(pods)
  : value && typeof value === 'object' ? [...(Array.isArray(value.containers) ? [value] : []), ...Object.values(value).flatMap(pods)] : []

test('each file is called after its type and its version', () => {
  assert.ok(files.length >= 12)
  for (const { name, type } of files) {
    assert.equal(name, `${type.metadata.name.replace(/^paved-/, '')}-${type.metadata.annotations['pavedroads.dev/version']}.yaml`)
    assert.match(type.apiVersion, /^openriti\.dev\//)
  }
})

test('a version that is on main never changes, because apps use it and the clusters read main', t => {
  const git = (...words: string[]) => execFileSync('git', words, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  try { git('fetch', '--quiet', 'origin', 'main') } catch (error) {
    if (process.env.CI) throw error
    return t.skip('GitHub gives no answer, so there is nothing to compare with.')          // on a train. The check of the pull request looks again
  }
  for (const path of git('ls-tree', '-r', '--name-only', 'FETCH_HEAD', 'types/').trim().split('\n'))
    assert.equal(files.find(file => `types/${file.name}` === path)?.text, git('show', `FETCH_HEAD:${path}`), `${path} is in use. Leave it as it is, and write the next version beside it`)
  for (const [build, types] of Object.entries(parse(git('show', 'FETCH_HEAD:versions.yaml')))) assert.deepEqual(versions[build], types, `${build} is in use. Write a line for the next version of the shared build`)
})

test('every version of the shared build names types that are here', () => {
  for (const [build, types] of Object.entries(versions)) {
    assert.match(build, /^v\d+\.\d+\.\d+$/)
    assert.deepEqual(Object.keys(types).sort(), ['api', 'custom', 'database', 'files', 'job', 'topic', 'web', 'worker'])
    for (const [type, version] of Object.entries(types)) assert.ok(files.some(file => file.name === `${STEM[type] ?? type}-${version}.yaml`), `${build}: there is no ${type} ${version}`)
    assert.equal(types.api, types.web)
  }
})

test('a new app begins with the newest version of the shared build, and that has its line here', () => {
  const newest = Object.keys(versions).at(-1)
  for (const language of ['node', 'java']) assert.equal(/\/app\.yml@(\S+)$/m.exec(readFileSync(`start/${language}/.github/workflows/ci.yml`, 'utf8'))?.[1], newest, `start/${language}`)
})

test('a cell holds forty pods and not one more', () => {
  const newest = files.filter(file => file.type.metadata.name === 'paved-app').at(-1)!
  assert.deepEqual(newest.type.spec.resources.find((one: any) => one.template.kind === 'ResourceQuota').template.spec, { hard: { pods: '40' } })
})

test('every default is safe: an identity of its own, no root, no extra powers, small, closed', () => {
  for (const { name, type } of files.filter(file => PROGRAMS.includes(file.type.metadata.name.slice(6)))) {
    const [pod] = pods(type.spec), [main] = pod.containers
    assert.equal(pod.securityContext.runAsNonRoot, true, name)
    assert.equal(pod.securityContext.runAsUser, 65532, name)
    assert.equal(pod.automountServiceAccountToken, false, name)
    assert.equal(pod.serviceAccountName, type.spec.resources.find((one: any) => one.template.kind === 'ServiceAccount').template.metadata.name, name)
    assert.match(pod.serviceAccountName, /parameters\.app \+ "\." \+ parameters\.part/, `${name}: no two components share an account`)
    assert.deepEqual(main.securityContext, { allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } }, name)
    const { properties } = type.spec.environmentConfigs.openAPIV3Schema
    assert.equal(properties.size.default, 'small', name)
    if (properties.open) assert.deepEqual([properties.open.default, properties.callers.default], [false, []], name)
    assert.deepEqual(type.spec.parameters.openAPIV3Schema.properties.reach.default, [], name)
  }
})

test('no program is started with a command, a file over it, or a command as its health check', () => {
  for (const { name, type } of files.filter(file => PROGRAMS.includes(file.type.metadata.name.slice(6)))) for (const one of containers(type.spec)) {
    assert.equal(one.command, undefined, name)
    assert.ok(!JSON.stringify([one.startupProbe, one.readinessProbe, one.livenessProbe]).includes('"exec"'), name)
    const mounts = [...String(one.volumeMounts).matchAll(/"mountPath": "([^"]+)"/g)].map(found => found[1])
    assert.deepEqual(mounts, ['/tmp', '/run/passes'], name)
  }
})

test('whatever asks for a name outside asks for it once, as it stands', () => {
  // Kubernetes tries a name with its own three endings first. Our closed names refuse each of them, and Security hears of "many blocked calls".
  const number = (name: string) => name.match(/\d+/g)!.reduce((sum, part) => sum * 1000 + Number(part), 0)
  for (const stem of [...PROGRAMS, 'files']) {
    const newest = files.filter(file => file.name.startsWith(`${stem}-`)).sort((a, b) => number(a.name) - number(b.name)).at(-1)!
    assert.ok(pods(newest.type).length, newest.name)
    for (const pod of pods(newest.type)) assert.deepEqual(pod.dnsConfig?.options, [{ name: 'ndots', value: '1' }], newest.name)
  }
})

test('every image of somebody else is named by its digest', () => {
  for (const { name, text } of files) for (const [, image] of text.matchAll(/^\s+image(?:Name)?: (.+)$/gm)) {
    if (image !== '${workload.container.image}') assert.match(image, /@sha256:[0-9a-f]{64}$/, name)
  }
})

test('no type uses a word that belongs to the language of the rules', () => {
  // `namespace` as the name of a parameter is refused only when OpenRiti renders it (tried on 25 December).
  for (const { name, type } of files) for (const half of ['parameters', 'environmentConfigs']) {
    assert.ok(!JSON.stringify(type.spec[half] ?? {}).includes('"namespace":'), name)
  }
})

test('a number of the cell file is made whole before we count with it', () => {
  // OpenRiti hands every number over with a point, and its language does not multiply that with a whole one.
  for (const { name, text } of files) assert.doesNotMatch(text, /\$\{[^}]*(?<!int\()\b(parameters|environmentConfigs)\.\w+ [*/] /, name)
})

test('a pass holds for the called app only, for one hour, and never for the cluster itself', () => {
  for (const { name, type, text } of files.filter(file => PROGRAMS.includes(file.type.metadata.name.slice(6)))) {
    assert.deepEqual(type.spec.parameters.openAPIV3Schema.properties.passes.default, [], name)
    const passes = [...text.matchAll(/"serviceAccountToken": (\{[^}]+\})/g)].map(found => found[1])
    assert.deepEqual(passes, ['{"path": called, "audience": called, "expirationSeconds": 3600}'], name)
    assert.match(text, /"mountPath": "\/run\/passes", "readOnly": true/, name)
  }
})

test('every program may send its traces to the collector, and to nobody else on its own', () => {
  for (const { name, type, text } of files.filter(file => PROGRAMS.includes(file.type.metadata.name.slice(6)))) {
    assert.match(text, /"name": "OTEL_EXPORTER_OTLP_ENDPOINT", "value": "http:\/\/opentelemetry-collector\.openriti-observability-plane\.svc\.cluster\.local:4318"/, name)
    const { egress } = type.spec.resources.find((one: any) => one.id === 'wall').template.spec
    const open = [...egress.matchAll(/"k8s:io\.kubernetes\.pod\.namespace": ([^,\n]+)/g)].map((found: string[]) => found[1])
    assert.deepEqual(open, ['"kube-system"', '"openriti-observability-plane"', 'r.cell'], name)
  }
})
