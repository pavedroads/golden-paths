// What waits in staging goes to every customer, and back again. practice-caller calls the app 60 times a minute meanwhile, or no release could keep the hour.
import type { Walk } from '../walk.ts'

export const walk: Walk = {
  ask: app => ['release', 'promote', app, '--reason', 'practice'],
  from: 'agreed',
  look: (pave, app) => pave('release', 'list', app).versions[0]?.share === 100,
  undo: { ask: app => ['release', 'rollback', app, '--reason', 'practice'], within: '5 minutes' }
}
