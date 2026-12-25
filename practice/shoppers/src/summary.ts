import type { Count } from './calls.ts'

/** Everything in one line, for a person and for a note in a run record. */
export function summary(played: { payments: number; refunds: number }, counts: Map<string, Count>, seconds: number): string {
  const all = [...counts].map(([address, { sent, answered, failed }]) => `${address}: ${sent} sent, ${answered} answered, ${failed} failed`)
  return `${played.payments} payments and ${played.refunds} refunds in ${timeOf(seconds)}. ${all.join('. ')}.`
}

const timeOf = (seconds: number) => seconds < 90 ? `${Math.round(seconds)} seconds` : `${Math.round(seconds / 60)} minutes`
