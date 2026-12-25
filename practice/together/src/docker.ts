// Asks Docker for something, and says what went wrong in Docker's own words.
import { spawn } from 'node:child_process'

/** Stands in front of each container, image and network here. With TOGETHER=two a second set runs beside the first, as together-two. */
export const SET = process.env.TOGETHER ? `together-${process.env.TOGETHER}` : 'together'
if (!/^[a-z0-9-]+$/.test(SET)) throw new Error('TOGETHER is one word of small letters, digits and dashes, such as TOGETHER=two')

export type Ended = { code: number; out: string; err: string }

/** Runs a program to its end. It never throws for a bad end: whoever asks looks at the code. */
export const runs = (program: string, args: string[], { cwd, input }: { cwd?: string; input?: string | Buffer } = {}): Promise<Ended> => new Promise((done, failed) => {
  const child = spawn(program, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] }), said = { out: '', err: '' }
  child.stdout.setEncoding('utf8').on('data', part => { said.out += part })
  child.stderr.setEncoding('utf8').on('data', part => { said.err += part })
  child.on('error', error => failed(new Error(`${program} does not start: ${error.message}`))).on('close', code => done({ code: code ?? 1, ...said }))
  child.stdin.on('error', () => {}).end(input)
})

/** The same, for work that has to end well. */
export async function must(program: string, args: string[], more: { cwd?: string; input?: string | Buffer } = {}): Promise<string> {
  const { code, out, err } = await runs(program, args, more)
  if (code !== 0) throw new Error(`${program} ${args.slice(0, 3).join(' ')} … ended with ${code}:\n${(err || out).trim().split('\n').slice(-15).join('\n')}`)
  return out.trim()
}

export const docker = (...args: string[]) => must('docker', args)
