/**
 * Which view and day the page is on, kept in the address: `?view=week&day=2027-02-10`,
 * so a link, Back and a reload all land on the same place. `all` is a leader's
 * day opened to every class. An older link's `date` is a Bikram Sambat day.
 */
import { useCallback, useMemo } from 'react'
import { useLocation, useRouter } from '@tanstack/react-router'
import { bsToGregorian } from '@edforge/date-utils'
import type { TimeView } from '@edforge/ui'
import { parseBsDay } from '../../../lib/calendar/search'
import { isView } from './views'

const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export interface Place {
  view: TimeView
  day: string
  all: boolean
}

export function readPlace(search: string, opens: TimeView, today: string): Place {
  const params = new URLSearchParams(search)
  const view = params.get('view')
  const day = params.get('day')
  const older = day ? null : parseBsDay(params.get('date') ?? undefined)
  return {
    view: isView(view) ? view : opens,
    day: day && ISO_DAY.test(day) ? day : older ? bsToGregorian(older.year, older.month, older.day).slice(0, 10) : today,
    all: params.get('all') === '1',
  }
}

export function writePlace(search: string, { view, day, all }: Place, today: string): string {
  const params = new URLSearchParams(search)
  params.delete('date')
  params.set('view', view)
  if (day === today) params.delete('day')
  else params.set('day', day)
  if (all) params.set('all', '1')
  else params.delete('all')
  return `?${params.toString()}`
}

export interface PlaceInTime extends Place {
  /** Moves without a step back: stepping through weeks isn't a journey. */
  move: (to: Partial<Place>) => void
  /** Opens a day from a month, or a week from a term: Back returns. */
  open: (to: Partial<Place>) => void
}

export function usePlaceInTime(opens: TimeView, today: string): PlaceInTime {
  const { history } = useRouter()
  const search = useLocation({ select: (location) => location.searchStr })
  const place = useMemo(() => readPlace(search, opens, today), [search, opens, today])
  const go = useCallback(
    (how: 'push' | 'replace', to: Partial<Place>) => {
      history[how](`${history.location.pathname}${writePlace(search, { ...place, all: false, ...to }, today)}`)
    },
    [history, search, place, today],
  )
  return { ...place, move: useCallback((to) => go('replace', to), [go]), open: useCallback((to) => go('push', to), [go]) }
}
