import { setTimeout as wait } from 'node:timers/promises'
import { Refused } from './platform/callers.ts'
import { answerOnce } from './platform/keys.ts'
import { sendLater } from './platform/outbox.ts'
import { PARTNERS, serve } from './platform/serve.ts'

export const start = async () => {
  await serve({
    'GET /slow': { action: 'anybody', answer: async () => { await wait(800); return { body: 'done' } } },
    'POST /form': { action: 'ask', answer: ({ body, caller }) => ({ status: 303, body: { amount: body.amount, caller }, headers: { location: '/there' } }) },
    'GET /balances/:business': { action: 'read', answer: ({ path, query, caller }) => ({ body: { business: path.business, day: query.get('day'), caller } }) },
    'GET /hello/:name': { action: 'anybody', answer: ({ path }) => ({ body: path.name }) },
    'GET /far': { action: 'anybody', answer: () => ({ status: 303, headers: { location: '/people/Łukasz' } }) },
    'POST /holds/:id/release': { action: 'ask', answer: call => answerOnce(call, async () => ({ status: 201, body: call.path.id })) },
    'GET /broken': { action: 'ask', answer: () => { throw new Error('an invented name') } },
    'POST /refunds': { action: 'ask', answer: call => answerOnce(call, async query => {
      await sendLater(query, 'asked', call.body.id, { id: call.body.id })
      return { status: 201, body: { refund: call.body.id } }
    }) }
  })
  await serve({ 'POST /callbacks/card-processor': { action: 'reply', answer: ({ caller, raw }) => {
    if (raw.length === 0) throw new Refused(401, 'This signature is not theirs.')          // plays a wrong one
    return { body: { caller, letters: raw.length } }
  } } }, PARTNERS)
}
