/**
 * What a web push becomes on a lock screen. A lock screen is public, so the
 * notification carries the TITLE only: anything else in the payload is never
 * shown, and what a note says stays behind the sign-in. A tap opens Messages
 * (on the conversation, when the push points to one), never a path the server
 * names that the app has no page for.
 */

export interface LockScreen {
  title: string
  options: { tag?: string; renotify?: boolean; icon: string; data: { url: string } }
}

/** What the worker tells an open window when a notification is tapped. */
export const OPEN_NOTICE = 'OPEN_NOTICE'

const GENERIC_TITLE = 'EdForge'
const MAX_TITLE = 120
const ICON = '/icon-192.png'
const CONVERSATION = /^\/messages\/(?:conversations\/)?([0-9a-f-]{36})\/?$/i

/** The in-app path a tap opens. */
export function tapTarget(link: unknown): string {
  if (typeof link !== 'string') return '/messages'
  const conversation = CONVERSATION.exec(link.split(/[?#]/)[0] ?? '')
  return conversation?.[1] ? `/messages?c=${conversation[1].toLowerCase()}` : '/messages'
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
  return { title, options: { ...(tag ? { tag, renotify: false } : {}), icon: ICON, data: { url: tapTarget(payload.link) } } }
}
