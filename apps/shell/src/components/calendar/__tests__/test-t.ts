/**
 * A stand-in `t` for the calendar tests: it prints the key and its
 * variables, so labels are asserted by structure, never by English copy.
 */
export function testT(key: string, options?: Record<string, unknown>): string {
  if (!options) return `{${key}}`
  const vars = Object.entries(options)
    .map(([k, v]) => `${k}=${String(v)}`)
    .join(',')
  return `{${key}|${vars}}`
}
