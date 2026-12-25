// Starts one component. The platform calls this program with nothing but the component's name: main.ts api
import { app, component } from './platform/app.ts'
import { makeTables } from './platform/database.ts'
import { print, printError } from './platform/lines.ts'
import { startOutbox } from './platform/outbox.ts'
import { stop } from './platform/stop.ts'

try {
  if (!app.components[component]) {
    print('app.yaml has no such component', { level: 'error', known: Object.keys(app.components).join(', ') })
    process.exit(1)
  }
  await makeTables()
  startOutbox()
  const { start } = await import(`./${component}.ts`)
  await start()
} catch (error) {
  printError('failed', error)
  await stop(1)
}
