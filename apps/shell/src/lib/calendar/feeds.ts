/**
 * Calendar subscription feeds (R4B-9): a read-only `.ics` link to the
 * school's calendar for a phone or desktop calendar app.
 *
 * - `GET /calendar-feeds` lists the caller's live feeds (never the token);
 * - `POST /calendar-feeds {schoolId}` makes one, or replaces it: the old link
 *   stops working, and the new token is shown once, here, never again;
 * - `DELETE /calendar-feeds?schoolId=` turns it off.
 *
 * The link is the API base plus `feedUrl`; it needs no sign-in, so it is the
 * person's to keep private. 403 `CALENDAR_FEED_FORBIDDEN`: their role may not
 * subscribe.
 */
import { isCode } from '@edforge/api-client'
import { apiDelete, apiGet, apiPost } from '../api'

export interface CalendarFeed {
  schoolId: string
  createdAt: string
  lastRotatedAt: string | null
}

export interface CreatedFeed {
  feedUrl: string
  token: string
}

export const feedsKey = ['calendar-feeds'] as const

export async function listFeeds(signal?: AbortSignal): Promise<CalendarFeed[]> {
  const res = await apiGet<{ items?: CalendarFeed[] }>('/calendar-feeds', undefined, { signal })
  return Array.isArray(res?.items) ? res.items : []
}

export const createFeed = (schoolId: string) => apiPost<CreatedFeed>('/calendar-feeds', { schoolId })

export const revokeFeed = (schoolId: string) => apiDelete<void>('/calendar-feeds', { params: { schoolId } })

const FEED_PATH = /^\/calendar-feeds\/[A-Za-z0-9_-]{43}\.ics$/

/** The link to paste into a calendar app: the API base (`/api` on this origin) plus `feedUrl`; null for a path the contract does not allow. */
export function feedLink(feedUrl: string, origin: string): string | null {
  return FEED_PATH.test(feedUrl) ? `${origin}/api${feedUrl}` : null
}

/** The `webcal:` form a calendar app opens straight away. */
export const webcalLink = (link: string) => link.replace(/^https?:/, 'webcal:')

export const isFeedForbidden = (err: unknown) => isCode(err, 'CALENDAR_FEED_FORBIDDEN')
