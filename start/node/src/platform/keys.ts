// A call that comes twice does its work once. The caller gives each piece of work a key, and may ask again when no answer came.
import { createHash } from 'node:crypto'
import { Refused } from './callers.ts'
import { together, type Query } from './database.ts'
import type { Answer, Call } from './serve.ts'

/**
 * answer: call => answerOnce(call, async query => { …; return { status: 201, body: { refund: id } } })
 * The same key with the same call gets the same answer again, as 200. Work, key and answer stand in one transaction.
 */
export async function answerOnce(call: Call, work: (query: Query) => Promise<Answer>): Promise<Answer> {
  const given = call.headers['idempotency-key'] as string | undefined
  if (!given || given.length > 200) throw new Refused(400, 'Please send a key of your own for this piece of work, in the header Idempotency-Key, with at most 200 letters. Then you can ask again, and nothing happens twice.')
  const key = `${call.caller} ${given}`, digest = createHash('sha256').update(call.raw).digest('hex')
  return together(async query => {
    const [first] = await query('insert into answers (key, digest, call) values ($1, $2, $3) on conflict do nothing returning key', [key, digest, call.what])
    if (!first) {
      // During a release the version before answers beside this one. It knows the digest of the body, and no address.
      const [before] = await query('select digest, call, body from answers where key = $1', [key])
      if (before.digest !== digest || (before.call ?? call.what) !== call.what) throw new Refused(409, 'This Idempotency-Key was used before, with something else in the call. Please take a new key for new work.')
      return { body: before.body }
    }
    const answer = await work(query)
    await query('update answers set body = $2 where key = $1', [key, JSON.stringify(answer.body)])
    return answer
  })
}
