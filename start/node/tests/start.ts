// Starts a component the way the platform does, for one test: const api = await start(t, 'api')
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import type { TestContext } from 'node:test'

export async function start(t: TestContext, component: string, environment: Record<string, string> = {}) {
  const program = spawn(process.execPath, ['src/main.ts', component], { env: { ...process.env, PORT: '0', ...environment }, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => program.kill('SIGKILL'))
  const lines: Record<string, any>[] = []
  const ended = once(program, 'exit').then(([code]) => code as number)
  const ready = new Promise<number>((good, bad) => {
    createInterface(program.stdout).on('line', line => {
      lines.push(JSON.parse(line))
      if (lines.at(-1)!.event === 'ready') good(lines.at(-1)!.port)
    })
    ended.then(code => bad(new Error(`${component} ended with ${code}: ${JSON.stringify(lines)}`)))
  })
  return { program, lines, ended, address: `http://127.0.0.1:${await ready}` }
}
