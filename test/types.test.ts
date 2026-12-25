// What can be seen in the files of the types without a cluster: names, versions, and that every default is safe.
import assert from 'node:assert/strict'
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

test('every version of the shared build names types that are here', () => {
  for (const [build, types] of Object.entries(versions)) {
    assert.match(build, /^v\d+\.\d+\.\d+$/)
    assert.deepEqual(Object.keys(types).sort(), ['api', 'custom', 'database', 'files', 'job', 'topic', 'web', 'worker'])
    for (const [type, version] of Object.entries(types)) assert.ok(files.some(file => file.name === `${STEM[type] ?? type}-${version}.yaml`), `${build}: there is no ${type} ${version}`)
    assert.equal(types.api, types.web)
  }
})

test('every default is safe: no root, no extra powers, small, closed', () => {
  for (const { name, type } of files.filter(file => PROGRAMS.includes(file.type.metadata.name.slice(6)))) {
    const [pod] = pods(type.spec), [main] = pod.containers
    assert.equal(pod.securityContext.runAsNonRoot, true, name)
    assert.equal(pod.securityContext.runAsUser, 65532, name)
    assert.equal(pod.automountServiceAccountToken, false, name)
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
    assert.deepEqual(one.volumeMounts.map((mount: any) => mount.mountPath), ['/tmp'], name)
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
