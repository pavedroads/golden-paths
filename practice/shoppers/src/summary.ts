import type { Count } from './calls.ts'

/** Everything in one line, for a person and for a note in a run record. */
export function summary(played: { payments: number; refunds: number }, counts: Map<string, Count>, seconds: number): string {
  const all = [...counts].map(([address, { sent, answered, failed }]) => `${address}: ${sent} sent, ${answered} answered, ${failed} failed`)
  return `${played.payments} payments and ${played.refunds} refunds in ${timeOf(seconds)}. ${all.join('. ')}.`
}

/** A short word in between, so that whoever watches sees that it still plays. */
export function soFar(counts: Map<string, Count>, minute: number, minutes: number): string {
  const sum = (what: keyof Count) => [...counts.values()].reduce((all, count) => all + count[what], 0)
  return `${minute} of ${minutes} minutes: ${sum('answered')} calls answered, ${sum('failed')} failed`
}

const timeOf = (seconds: number) => seconds < 90 ? `${Math.round(seconds)} seconds` : `${Math.round(seconds / 60)} minutes`
