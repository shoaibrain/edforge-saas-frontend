/** "Try again after 11:48 AM.", or an hour when the server names no wait. */
export function triedAgainAfter(retryAfterSeconds: number | undefined, now = new Date()): string {
  if (!retryAfterSeconds) return 'Try again in an hour.'
  const at = new Date(now.getTime() + retryAfterSeconds * 1000)
  return `Try again after ${at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`
}

/** The school in a sentence, when this tab does not know its name. */
export const schoolOr = (name: string | undefined) => name || 'your school'
