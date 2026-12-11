/**
 * An email worth showing. Imports and staff without a login get a reserved
 * `.invalid` address (RFC 2606) as a placeholder; it is no address, so it is
 * never shown or mailed (#752 ST-1).
 */
export function shownEmail(email: string | null | undefined): string | undefined {
  const value = email?.trim()
  return value && !/\.invalid$/i.test(value) ? value : undefined
}

/** An email as the server compares it: trimmed and lower-cased. */
export function normalizedEmail(email: string | null | undefined): string {
  return email?.trim().toLowerCase() ?? ''
}

/**
 * A placeholder address at the reserved `.invalid` top-level domain: it can
 * never receive mail, so the server refuses a login or an invite for it
 * (400/409 EMAIL_NOT_DELIVERABLE). Same rule as the server's.
 */
export function isPlaceholderEmail(email: string | null | undefined): boolean {
  const value = normalizedEmail(email)
  const domain = value.slice(value.lastIndexOf('@') + 1)
  return value.includes('@') && domain.slice(domain.lastIndexOf('.') + 1) === 'invalid'
}
