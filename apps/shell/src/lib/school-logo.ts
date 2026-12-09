/** A school's versioned logo path when it has one (#1628 R4B-7); a school read without it has none. */
export function logoOf(school: object | null | undefined): string | undefined {
  const url = (school as { logoUrl?: unknown } | null | undefined)?.logoUrl
  return typeof url === 'string' && url ? url : undefined
}
