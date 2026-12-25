// People who press again when no answer came, always with the same key. So a payment or a refund happens once, whatever goes wrong behind the page.
import { setTimeout as wait } from 'node:timers/promises'
import { saidIn, type Bill, type Cafe, type Wish } from '../../shoppers/src/cafe.ts'

export type Paid = { payment: string; state: 'taken' | 'declined'; amount: number; presses: number }

/** Until the page says how it ended. */
export async function pay(cafe: Cafe, bill: Bill, patience = 120): Promise<Paid> {
  for (let presses = 1; presses <= patience; presses++) {
    const answer = await cafe.pay(bill)
    if (answer && answer.status < 500) {
      const { payment, state, message } = JSON.parse(answer.text)
      if (state === 'taken' || state === 'declined') return { payment, state, amount: bill.amount, presses }
      if (state !== 'asked') throw new Error(`payments says ${answer.status}: ${message}`)
    }
    await wait(1000)
  }
  throw new Error(`Nobody told the customer in ${patience} presses whether they paid.`)
}

/** True when the page says yes, or the sentence with which it says no. */
export async function giveBack(cafe: Cafe, wish: Wish, patience = 120): Promise<true | string> {
  for (let presses = 1; presses <= patience; presses++) {
    const answer = await cafe.giveBack(wish)
    if (answer?.status === 303) return true
    if (answer && answer.status < 500) return saidIn(answer)
    await wait(1000)
  }
  throw new Error(`Nobody told ${cafe.name} in ${patience} presses whether the money goes back.`)
}

/** Asks one tool of the café's agent. */
export async function agent(address: string, cafe: Cafe, tool: string): Promise<any> {
  const answer = await fetch(`${address}/mcp`, {
    method: 'POST', headers: { authorization: `Bearer ${cafe.key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: {} } })
  })
  return (await answer.json()).result.structuredContent
}
