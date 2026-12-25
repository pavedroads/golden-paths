// The component `starter-type`: it answers calls from other programs. Each route names the action that a caller needs in app.yaml.
import { app } from './platform/app.ts'
import { serve } from './platform/serve.ts'

export const start = () => serve({
  'GET /': { action: 'anybody', answer: () => ({ body: { name: app.name, purpose: app.purpose } }) }
})
