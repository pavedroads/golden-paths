// Says which address belongs to which component, in the words of Cilium. `outward` asks for this list, because it never believes what a caller says about itself.
import { resolve4 } from 'node:dns/promises'
import type { Program } from './main.ts'

const CELL = 'k8s:io.cilium.k8s.namespace.labels.'

export const endpoints = (programs: Program[]) => Promise.all(programs.map(async ({ app, component, full, environment, namespace }) => ({
  status: {
    identity: { labels: [`k8s:io.kubernetes.pod.namespace=${namespace}`, `${CELL}pavedroads.dev/app=${app}`, `${CELL}openriti.dev/environment=${environment}`, `k8s:pavedroads.dev/component=${component}`] },
    networking: { addressing: (await resolve4(full).catch(() => [])).map(ipv4 => ({ ipv4 })) }
  }
})))
