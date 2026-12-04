/**
 * An email worth showing. Imports and staff without a login get a reserved
 * `.invalid` address (RFC 2606) as a placeholder; it is no address, so it is
 * never shown or mailed (#752 ST-1).
 */
export function shownEmail(email: string | null | undefined): string | undefined {
  const value = email?.trim()
  return value && !/\.invalid$/i.test(value) ? value : undefined
}
