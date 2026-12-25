// The five apps on one laptop:   node together.ts up   |   run payouts/payout-file   |   down
import { doorsOf } from './src/doors.ts'
import { readApps } from './src/apps.ts'
import { down, job, up } from './src/run.ts'

const [what, which = ''] = process.argv.slice(2)

try {
  if (what === 'up') {
    console.log('Fetching the apps, building five images and starting everything. The first time this takes some minutes …')
    const { port, addressOf } = await up(from => console.log(from))
    console.log('All five apps are ready. Begin at merchant-app. These addresses are open:')
    for (const { host, path } of doorsOf(readApps()).filter(door => door.path === '/')) console.log(`  http://${host}:${port}/`)
    console.log(`Let customers come:  node ../shoppers/shoppers.ts --at ${addressOf('merchant-app')} --minutes 15`)
    console.log('Run a job:           node together.ts run payouts/payout-file\nTake it all away:    npm run down')
  } else if (what === 'run' && which.includes('/')) {
    const [app, name] = which.split('/'), { code, out, err } = await job(app, name)
    process.stdout.write(out || err)
    process.exitCode = code
  } else if (what === 'down') {
    await down()
    console.log('Everything is gone: containers, network, data and the images of the apps.')
  } else {
    console.log('node together.ts up                starts the five apps\nnode together.ts run <app>/<job>   runs a job once\nnode together.ts down              takes everything away')
    process.exitCode = 2
  }
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
