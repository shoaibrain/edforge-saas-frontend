/**
 * "To follow up" on a counselor's Today: absences with no note, then watch-list
 * students over a school line, and the way to everyone the counselor follows.
 * A list that was not read whole never reads as empty.
 */
import { useState } from 'react'
import { useAttendanceFollowUps, useWatchList } from '@edforge/api-client/hooks'
import { followUpRows, watchRows, type FollowRow } from './model/follow-ups'
import { plural } from './model/words'

const SHOWN = 3

export interface CounselorFollowUps {
  loading: boolean
  /** Nothing can be said about who needs following up. */
  failed: boolean
  retry: () => void
  list?: { rows: FollowRow[]; summary?: string; foot?: { text: string; label: string; onSelect: () => void } }
}

export function useCounselorFollowUps(schoolId: string, { canRead }: { canRead: boolean }): CounselorFollowUps {
  const absences = useAttendanceFollowUps(schoolId, { canRead })
  const watch = useWatchList(schoolId, { canRead })
  const [all, setAll] = useState(false)

  const absent = absences.state === 'ready' && absences.data ? followUpRows(absences.data) : []
  const watched = watch.state === 'ready' && watch.data ? watchRows(watch.data.items) : []
  const listed = new Set(absent.map((r) => r.studentId))
  const others = watched.filter((r) => !listed.has(r.studentId))
  const flagged = [...absent, ...others.filter((r) => r.flagged)]
  const mine = watch.state === 'ready' ? watch.data?.mineTotal ?? 0 : 0

  // 'off' is a school or server without that list, which leaves nothing missing.
  const unread = (state: string) => state === 'failed' || state === 'missing'
  const short = (!!watch.data?.partial || watch.stale || unread(watch.state)) || (!!absences.data?.partial || absences.stale || unread(absences.state))
  const answered = absences.state === 'ready' || watch.state === 'ready'
  const more = !!absences.data?.hasMore
  const rows = all ? [...flagged, ...others.filter((r) => !r.flagged)] : flagged.slice(0, SHOWN)
  const nothing = flagged.length === 0 && rows.length === 0
  const failed = canRead && (unread(absences.state) ? rows.length === 0 && mine === 0 : nothing && mine === 0 && (short || more))

  const summary = short ? 'This list may be missing students.'
    : more ? `${absent.length} of ${plural(absences.data!.total, 'student')} absent with no note.`
    // Only absences and the watch list are read (referrals and students who ask are not recorded yet).
    : flagged.length === 0 ? (watch.state === 'ready' ? 'No one on your list needs following up.' : 'No absences are waiting for a note.')
    : undefined

  return {
    loading: absences.state === 'loading' || watch.state === 'loading',
    failed,
    retry: () => { void absences.refetch(); void watch.refetch() },
    list: !canRead || failed || !answered ? undefined : {
      rows,
      summary,
      foot: mine > 0 ? { text: `You follow ${plural(mine, 'student')}`, label: all ? 'Show less' : 'See all', onSelect: () => setAll((open) => !open) } : undefined,
    },
  }
}
