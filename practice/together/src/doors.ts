// The public addresses, by the same rule as in the clusters: the page or the api of an app answers at <app>.<environment>, another component at <component>-<app>.<environment>.
// A page for our own people has `staff` in its address, and a partner reaches only the one path for its reply.
import { partsOf, type App } from './apps.ts'

/** The partners have an address in staging and in production, and none in development. */
export const ENVIRONMENT = 'staging'
const HOME = `${ENVIRONMENT}.pavedroads.localhost`

export type Door = { host: string; path: string; to: string; staff?: true }

export const doorsOf = (apps: App[]): Door[] => partsOf(apps).flatMap(({ app, name, component, full }) => {
  const front = app.components.web ? 'web' : 'api', host = name === front ? app.name : `${name}-${app.name}`
  const openTo = Array.isArray(component.openTo) ? component.openTo : Object.keys(component.openTo ?? {})
  return openTo.flatMap((who): Door[] => {
    if (who === 'public' || who === 'agents') return [{ host: `${host}.${HOME}`, path: '/', to: `${full}:8080` }]
    if (who === 'staff' || who.startsWith('team/')) return [{ host: `${host}.staff.${HOME}`, path: '/', to: `${full}:8080`, staff: true }]
    if (who.startsWith('partner/')) return [{ host: `${host}.${HOME}`, path: `/callbacks/${who.slice(8)}`, to: `${full}:8082` }]
    return []
  })
})
