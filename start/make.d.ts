/** What a person says when an app begins. All of it stands in app.yaml afterwards. */
export type Answers = {
  name: string
  owner: string
  purpose: string
  tier: 'critical' | 'standard' | 'low'
  data: 'public' | 'internal' | 'confidential'
  type: 'api' | 'web' | 'worker' | 'job'
  language: 'node' | 'java'
}

/** Every file of a new app: its path, and what is in it. The first component is called like its type. `start` is this folder, or a copy of it. */
export function make(answers: Answers, start?: string): Map<string, string>

/**
 * One more component for an app that exists: its files, its block for app.yaml, and the resources that it needs.
 * A file that the app has already stays as it is. Only `tables/test-data.sql` gets the new lines at its end.
 */
export function add(
  what: { name: string; language: Answers['language']; type: Answers['type']; component: string },
  start?: string
): { files: Map<string, string>; component: Record<string, unknown>; resources: Record<string, Record<string, unknown>> }
