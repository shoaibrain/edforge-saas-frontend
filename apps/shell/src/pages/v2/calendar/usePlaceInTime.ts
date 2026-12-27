/**
 * Which view and day the page is on, kept in the address: `?view=week&day=2027-02-10`,
 * so a link, Back and a reload all land on the same place. `all` is a leader's
 * day opened to every class; `add` is the New event form. An older link's `date` is a Bikram Sambat day.
 */
import { useCallback, useMemo } from 'react'
import { useLocation, useRouter } from '@tanstack/react-router'
import { bsToGregorian } from '@edforge/date-utils'
import type { TimeView } from '@edforge/ui'
import { ISO_DAY, parseBsDay } from '../../../lib/calendar/search'
import { isView } from './views'

export interface Place {
  view: TimeView
  day: string
  all: boolean
  /** What a link opens with its quick look. */
  item?: string
  /** Writing a new event. */
  add: boolean
}

export function readPlace(search: string, opens: TimeView, today: string, writes: TimeView = opens): Place {
  const params = new URLSearchParams(search)
  const view = params.get('view')
  const day = params.get('day')
  const older = day ? null : parseBsDay(params.get('date') ?? undefined)
  const add = params.get('add') === '1'
  return {
    view: isView(view) ? view : add ? writes : opens,
    day: day && ISO_DAY.test(day) ? day : older ? bsToGregorian(older.year, older.month, older.day).slice(0, 10) : today,
    all: params.get('all') === '1',
    add,
    ...(params.get('item') && { item: params.get('item')! }),
  }
}

export function writePlace(search: string, { view, day, all, item, add }: Place, today: string): string {
  const params = new URLSearchParams(search)
  params.delete('date')
  params.set('view', view)
  if (day === today) params.delete('day')
  else params.set('day', day)
  if (all) params.set('all', '1')
  else params.delete('all')
  if (item) params.set('item', item)
  else params.delete('item')
  if (add) params.set('add', '1')
  else params.delete('add')
  return `?${params.toString()}`
}

export interface PlaceInTime extends Place {
  /** Moves without a step back: stepping through weeks isn't a journey. */
  move: (to: Partial<Place>) => void
  /** Opens a day from a month, or a week from a term: Back returns. */
  open: (to: Partial<Place>) => void
  /** The address of that same place. */
  hrefOf: (to: Partial<Place>) => string
}

/** `writes` is the view behind a new event whose link names none: the one that shows where it lands. */
export function usePlaceInTime(opens: TimeView, today: string, writes?: TimeView): PlaceInTime {
  const { history } = useRouter()
  const search = useLocation({ select: (location) => location.searchStr })
  const place = useMemo(() => readPlace(search, opens, today, writes), [search, opens, today, writes])
  const hrefOf = useCallback((to: Partial<Place>) => `${history.location.pathname}${writePlace(search, { ...place, all: false, item: undefined, add: false, ...to }, today)}`, [history, search, place, today])
  const go = useCallback((how: 'push' | 'replace', to: Partial<Place>) => history[how](hrefOf(to)), [history, hrefOf])
  return { ...place, move: useCallback((to) => go('replace', to), [go]), open: useCallback((to) => go('push', to), [go]), hrefOf }
}
