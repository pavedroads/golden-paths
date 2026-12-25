// Takes one of our repositories from GitHub, as it stands on `main`. They are public, so nobody signs in.
import { mkdir, rm } from 'node:fs/promises'
import { must } from './docker.ts'

export async function fetchMain(repository: string, to: string): Promise<void> {
  const from = `https://codeload.github.com/pavedroads/${repository}/tar.gz/refs/heads/main`
  const answer = await fetch(from).catch(error => { throw new Error(`GitHub does not answer: ${error.cause?.message ?? error.message}`) })
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status} for ${from}`)
  await rm(to, { recursive: true, force: true })
  await mkdir(to, { recursive: true })
  await must('tar', ['-xzf', '-', '-C', to, '--strip-components=1'], { input: Buffer.from(await answer.arrayBuffer()) })
}
