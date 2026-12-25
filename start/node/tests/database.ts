// A small PostgreSQL inside the test: process.env.DB_URL = await startDatabase(t)
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'

export async function startDatabase(t: { after: (work: () => Promise<void>) => void }): Promise<string> {
  const db = await PGlite.create()
  const server = new PGLiteSocketServer({ db, port: 0, maxConnections: 20 })
  await server.start()
  t.after(async () => { await server.stop(); await db.close() })
  return `postgresql://app:none@${server.getServerConn()}/postgres`
}
