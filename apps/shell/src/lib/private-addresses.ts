/**
 * A paper check's address carries the token that opens a student's check, so
 * neither analytics service is told of it.
 */
export function withoutPaperChecks<T extends { url: string }>(event: T): T | null {
  return /(\/|%2F)verify(\/|%2F)/i.test(event.url) ? null : event
}
