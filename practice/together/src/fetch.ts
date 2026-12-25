// Takes from GitHub what stands on `main` of our repositories. They are public, so nobody signs in.
import { mkdir, rm } from 'node:fs/promises'
import { must } from './docker.ts'

/** What lies at this address. Nothing when GitHub has nothing there. */
async function ask(address: string): Promise<Response | undefined> {
  const answer = await fetch(address).catch(error => { throw new Error(`GitHub does not answer: ${error.cause?.message ?? error.message}`) })
  if (answer.status === 404) return undefined
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status} for ${address}`)
  return answer
}

/** One repository. When it has more than one name, the first that GitHub knows counts. */
export async function fetchMain(names: string[], to: string): Promise<void> {
  for (const name of names) {
    const answer = await ask(`https://codeload.github.com/pavedroads/${name}/tar.gz/refs/heads/main`)
    if (!answer) continue
    await rm(to, { recursive: true, force: true })
    await mkdir(to, { recursive: true })
    return void await must('tar', ['-xzf', '-', '-C', to, '--strip-components=1'], { input: Buffer.from(await answer.arrayBuffer()) })
  }
  throw new Error(`GitHub has no repository of ours called ${names.join(' or ')}.`)
}

/** One file of a repository. */
export async function fileOnMain(repository: string, path: string): Promise<string> {
  const address = `https://raw.githubusercontent.com/pavedroads/${repository}/main/${path}`, answer = await ask(address)
  if (!answer) throw new Error(`There is nothing at ${address}`)
  return answer.text()
}
