/**
 * What a web push becomes on a lock screen. A lock screen is public, so the
 * notification carries the TITLE only (#2200 handoff 1.4): the payload's
 * `body` can name a child and is never shown; what a note says stays in the
 * inbox behind the sign-in. A tap opens the inbox (or the conversation the
 * push points to), never a path the server names that we have no screen for.
 */

export interface LockScreen {
  title: string
  options: { tag?: string; data: { url: string }; renotify?: boolean }
}

const GENERIC_TITLE = 'EdForge'
const MAX_TITLE = 120
const CONVERSATION = /^\/messages\/(?:conversations\/)?([0-9a-f-]{36})\/?$/i

/** The in-app path a tap opens. */
export function tapTarget(link: unknown): string {
  if (typeof link !== 'string') return '/messages'
  const path = link.split(/[?#]/)[0]
  const conversation = CONVERSATION.exec(path)
  return conversation ? `/messages/conversations/${conversation[1].toLowerCase()}` : '/messages'
}

/** A malformed or empty payload still shows the generic title, so a note is never lost silently. */
export function lockScreenOf(raw: string | undefined | null): LockScreen {
  let payload: { title?: unknown; link?: unknown; tag?: unknown } = {}
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    if (parsed && typeof parsed === 'object') payload = parsed as typeof payload
  } catch {
    payload = {}
  }
  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, MAX_TITLE) : GENERIC_TITLE
  const tag = typeof payload.tag === 'string' && payload.tag ? payload.tag.slice(0, 64) : undefined
  return { title, options: { ...(tag ? { tag, renotify: false } : {}), data: { url: tapTarget(payload.link) } } }
}
