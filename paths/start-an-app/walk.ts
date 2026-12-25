// An app from nothing, and away again. Once a month for real, and as a plan in every other night.
import type { Walk } from '../walk.ts'

export const walk: Walk = {
  ask: app => ['app', 'create', app, '--type', 'api', '--team', 'platform', '--purpose', 'Shows that a new app still starts, and goes again', '--tier', 'low', '--data', 'public'],
  from: 'asked',
  look: (pave, app) => pave('app', 'status', app).runs.places.some((place: { environment: string, healthy: boolean }) => place.environment === 'development' && place.healthy),
  undo: { ask: app => ['app', 'retire', app, '--reason', 'practice'] }
}
