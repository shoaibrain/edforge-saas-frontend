/**
 * What a web push becomes on a lock screen. A lock screen is public, so the
 * notification carries the TITLE only: anything else in the payload is never
 * shown, and what a note says stays behind the sign-in. A tap opens the app,
 * never a path the server names that the app may have no page for.
 */
export interface LockScreen {
  title: string
  options: { tag?: string; renotify?: boolean; icon: string }
}

const GENERIC_TITLE = 'EdForge'
const MAX_TITLE = 120
const ICON = '/icon-192.png'

/** A malformed or empty payload still shows the generic title, so a note is never lost silently. */
export function lockScreenOf(raw: string | undefined | null): LockScreen {
  let payload: { title?: unknown; tag?: unknown } = {}
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    if (parsed && typeof parsed === 'object') payload = parsed as typeof payload
  } catch {
    payload = {}
  }
  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, MAX_TITLE) : GENERIC_TITLE
  const tag = typeof payload.tag === 'string' && payload.tag ? payload.tag.slice(0, 64) : undefined
  return { title, options: { ...(tag ? { tag, renotify: false } : {}), icon: ICON } }
}
