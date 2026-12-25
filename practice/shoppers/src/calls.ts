// Makes a call as a browser does, once, and counts how it went. It never asks a second time by itself: a call that fails is what we want to see.
export type Count = { sent: number; answered: number; failed: number }
export type Answer = { status: number; text: string; headers: Headers }

/** Longer than the door in front of the apps waits. */
const PATIENCE = 20_000

export class Calls {
  /** By address, such as payments.production.pavedroads.localhost:7080 */
  readonly counts = new Map<string, Count>()

  /** Undefined when no answer came. Failed means no answer, or a number from 500 on. A no, such as a card that is declined, is an answer. */
  async send(method: string, url: string, headers: Record<string, string> = {}, body?: string): Promise<Answer | undefined> {
    const { host } = new URL(url), count = this.counts.get(host) ?? { sent: 0, answered: 0, failed: 0 }
    this.counts.set(host, count)
    count.sent++
    const answer = await fetch(url, { method, headers: { 'user-agent': 'shoppers (invented people)', ...headers }, body, redirect: 'manual', signal: AbortSignal.timeout(PATIENCE) })
      .then(async answer => ({ status: answer.status, text: await answer.text(), headers: answer.headers }), () => undefined)
    if (answer && answer.status < 500) count.answered++
    else count.failed++
    return answer
  }
}
