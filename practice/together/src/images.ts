// Builds one image for each app from a copy of its folder, in the way of the shared build. The folder itself stays as it is.
import { appendFile, cp, mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import type { App } from './apps.ts'
import { docker, must, SET } from './docker.ts'
import { fetchMain } from './fetch.ts'

const GROWN = /\/(node_modules|build|\.git)$/
const copy = async (from: string, to: string) => cp(await realpath(from), to, { recursive: true, filter: path => !GROWN.test(path) })

export async function makeImages(apps: App[]): Promise<{ partnerPort: (name: string) => number }> {
  const place = await mkdtemp(`${tmpdir()}/together-`)
  try {
    const [partnerPort] = await Promise.all([
      partners(place),
      docker('build', '--quiet', '--tag', `${SET}-cluster`, `${import.meta.dirname}/../cluster`),
      ...apps.map(async ({ name, folder }) => {
        await copy(folder, `${place}/${name}`)
        await must('npm', ['run', 'build'], { cwd: `${place}/${name}` })
        await docker('build', '--quiet', '--tag', `${SET}-${name}`, `${place}/${name}`)
      })
    ])
    return { partnerPort }
  } finally {
    await rm(place, { recursive: true, force: true })
  }
}

/** `outward`, the program that plays the partners, with the files that say what may leave us for each of them. Its own rule says at which port a partner answers. */
async function partners(place: string): Promise<(name: string) => number> {
  const [clusters, guardrails] = await Promise.all([other('platform-clusters', place, process.env.PLATFORM_CLUSTERS), other('security-guardrails', place, process.env.SECURITY_GUARDRAILS)])
  const folder = `${place}/partners`, program = `${folder}/build/program`
  await copy(`${clusters}/outward`, folder)
  await copy(`${guardrails}/partners`, `${folder}/cards`)
  await mkdir(program, { recursive: true })
  await must('sh', ['-c', 'cp *.ts package*.json build/program && npm ci --prefix build/program --omit=dev --ignore-scripts --prefer-offline --no-audit --no-fund'], { cwd: folder })
  await appendFile(`${folder}/Dockerfile`, '\nCOPY cards /etc/partners/\n')
  await rm(`${folder}/.dockerignore`, { force: true })
  await docker('build', '--quiet', '--tag', `${SET}-partners`, folder)
  return (await import(`${program}/partners.ts`)).partnerPort
}

/** Another repository of ours: your own clone, or what stands on `main`. */
async function other(repository: string, place: string, own?: string): Promise<string> {
  if (own) return own
  await fetchMain(repository, `${place}/${repository}`)
  return `${place}/${repository}`
}
