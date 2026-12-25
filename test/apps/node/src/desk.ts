import { serve } from './platform/serve.ts'

// Open to agents, and nobody looks at their keys: it must not start.
export const start = () => serve({ 'GET /desk': { action: 'read', answer: () => ({ body: 'in' }) } })
