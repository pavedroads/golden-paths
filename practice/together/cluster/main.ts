// Plays what the clusters do for the five apps: the door with the public addresses, the passes, the question whether everybody is ready,
// and for `outward` the answer to "whose address is this?". Nothing in here belongs to an app.
import { createServer } from 'node:http'
import { openDoor, type Door } from './door.ts'
import { handOut } from './passes.ts'
import { endpoints } from './who.ts'

export type Program = { app: string; component: string; full: string; calls: string[]; environment: string; namespace: string }
type Cluster = { key: string; programs: Program[]; waitFor: string[]; doors: Door[] }

const { key, programs, waitFor, doors }: Cluster = JSON.parse(process.env.CLUSTER!)

handOut(key, programs)
openDoor(doors, waitFor).listen(8080)
createServer(async (_, reply) => reply.end(JSON.stringify({ items: await endpoints(programs) }))).listen(8081)
process.on('SIGTERM', () => process.exit(0))
