/**
 * The reads behind a residence head's Today: the residences they look after,
 * who lives there, the open passes, and the school's days ahead.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useOwnAccount, usePasses, useResidences, useResidencies } from '@edforge/api-client/hooks'
import { addIsoDays } from '@edforge/date-utils'
import { getCalendarDates } from '../../../services/calendar.service'
import { datesBetween } from './model/parent-today'
import { passesAsked, passesOut, toCount } from './model/warden-today'

/** Far enough to find the next two dates that change a day. */
const AHEAD = 30

export function useWardenToday(schoolId: string, today: string, userId: string) {
  const own = useOwnAccount(userId)
  const staffId = own.state === 'ready' ? own.data?.staffId : undefined
  const residences = useResidences(schoolId)
  const stays = useResidencies(schoolId)
  const passes = usePasses(schoolId)
  const from = addIsoDays(today, 1)
  const until = addIsoDays(today, AHEAD)
  const calendar = useQuery({
    queryKey: ['calendar-dates', schoolId, from, until],
    queryFn: () => getCalendarDates(schoolId, { startDate: from, endDate: until, limit: 100 }),
    staleTime: 5 * 60_000,
  })

  // A warden who also has a wider right is sent every residence: only their own count here.
  const mine = useMemo(() => (residences.data ?? []).filter((r) => r.isActive && !!staffId && !!r.wardenStaffIds?.includes(staffId)), [residences.data, staffId])
  const ids = useMemo(() => new Set(mine.map((r) => r.residenceId)), [mine])
  const open = useMemo(() => (passes.data ?? []).filter((p) => ids.has(p.residenceId)), [passes.data, ids])
  const coming = useMemo(() => {
    const read = new Map((calendar.data?.items ?? []).map((d) => [d.date.slice(0, 10), d]))
    // A residence runs through every dated day, so any named event counts, not only those that change staff hours.
    return datesBetween(from, until).flatMap((date) => {
      const day = read.get(date)
      const [title, ...others] = (day?.calendarEvents ?? []).flatMap((e) => (e.description ? [e.description] : []))
      return title ? [{ date, title, others, noSchool: !!day?.isHoliday }] : []
    }).slice(0, 2)
  }, [calendar.data, from, until])

  const homes = { loading: own.state === 'loading' || residences.state === 'loading', failed: own.state === 'failed' || residences.state === 'failed' }
  const asked = passesAsked(open)
  const out = passesOut(open)
  return {
    off: residences.state === 'off',
    loading: homes.loading || passes.state === 'loading',
    names: mine.map((r) => r.name),
    passes: {
      failed: homes.failed || passes.state === 'failed',
      asked,
      out,
      retry: () => void Promise.all([residences.refetch(), passes.refetch()]),
    },
    tonight: {
      // Who is out changes the count, so it waits for the passes too.
      loading: homes.loading || stays.state === 'loading' || passes.state === 'loading',
      failed: homes.failed || stays.state === 'failed' || passes.state === 'failed',
      ...toCount(stays.data ?? [], out, ids),
      retry: () => void Promise.all([residences.refetch(), stays.refetch(), passes.refetch()]),
    },
    coming: { loading: calendar.isLoading, failed: calendar.isError, rows: coming, retry: () => void calendar.refetch() },
  }
}
