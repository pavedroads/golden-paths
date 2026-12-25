// The practice app asks to call practice-partner, a small program of ours. The way back is a pull request, so the night run of Pave does it.
import type { Walk } from '../walk.ts'

export const walk: Walk = {
  ask: app => ['partner', 'request', 'practice-partner', '--app', app, '--sends', 'nothing about people', '--reason', 'practice'],
  from: 'asked',
  look: (pave, app) => pave('app', 'status', app).name === app
}
