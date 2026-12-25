// Reads what stands under `settings` and `secrets` in app.yaml. The platform hands both over as words of the environment.

/** setting('REFUND_WINDOW_DAYS'). The program does not start without it, so nobody finds out at night. */
export function setting(name: string): string {
  const value = process.env[name]
  if (value === undefined) throw new Error(`${name} is missing. Write it in app.yaml under "settings", or under "secrets" and then run: pave secret set`)
  return value
}
