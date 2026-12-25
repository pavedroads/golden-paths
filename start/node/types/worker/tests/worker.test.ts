import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { startDatabase } from './database.ts'

process.env.DB_URL = await startDatabase({ after })
const { closeDatabase, makeTables, query } = await import('../src/platform/database.ts')
const { take } = await import('../src/starter-type.ts')
await makeTables()
after(closeDatabase)

test('The same message, twice', async () => {
  assert.equal(await take({ id: 'one' }, 'key-1'), true)
  assert.equal(await take({ id: 'one' }, 'key-1'), false)
  assert.deepEqual(await query('select id from work'), [{ id: 'one' }])
})
