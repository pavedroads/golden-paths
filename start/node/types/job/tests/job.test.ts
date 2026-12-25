import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { startDatabase } from './database.ts'

process.env.DB_URL = await startDatabase({ after })
const { closeDatabase, makeTables, query } = await import('../src/platform/database.ts')
const { workOf } = await import('../src/starter-type.ts')
await makeTables()
after(closeDatabase)

test('Started twice', async () => {
  assert.equal(await workOf('2026-12-25'), true)
  const before = await query('select * from days')
  assert.equal(await workOf('2026-12-25'), false)
  assert.deepEqual(await query('select * from days'), before)
})
