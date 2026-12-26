import { scrubAddress } from './scrub-address'

/**
 * A paper check's address carries the token that opens a student's check, so
 * neither analytics service is told of it.
 */
export function withoutPaperChecks<T extends { url: string }>(event: T): T | null {
  return /(\/|%2F)verify(\/|%2F)/i.test(event.url) ? null : event
}

/** What both analytics services are given: no paper check, and no public link's token. */
export const privateAddress = <T extends { url: string }>(event: T): T | null => withoutPaperChecks(event) && scrubAddress(event)
