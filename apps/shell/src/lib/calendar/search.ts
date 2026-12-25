/**
 * `/calendar` URL state (#717 CA-01): `?school=&view=&date=&layers=&event=`.
 * Kept free of calendar views so the router can validate without loading them.
 * `date` is a BS day (2083-08-16); `layers` is a comma list, `none` when every
 * layer is off.
 */
import { isValidBSDate } from '@edforge/date-utils'
import { isCalendarLens, type CalendarLens } from './lens'

export const CALENDAR_VIEWS = ['day', 'week', 'month', 'year', 'schedule'] as const
export type CalendarPageView = (typeof CALENDAR_VIEWS)[number]

export const LAYER_IDS = ['events', 'closures', 'terms', 'staff', 'fees', 'leave'] as const
export type LayerId = (typeof LAYER_IDS)[number]

export interface CalendarSearch {
  school?: string
  view?: CalendarPageView
  date?: string
  /** The day and the opened day of the approved Calendar (pages/v2/calendar). */
  day?: string
  all?: string
  layers?: string
  lens?: CalendarLens
  event?: string
}

export const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const BS_DAY = /^(\d{4})-(\d{2})-(\d{2})$/

export function parseBsDay(value: string | undefined): { year: number; month: number; day: number } | null {
  const m = value ? BS_DAY.exec(value) : null
  if (!m) return null
  const bs = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
  return isValidBSDate(bs) ? bs : null
}

export function formatBsDay(bs: { year: number; month: number; day: number }): string {
  return `${bs.year}-${String(bs.month).padStart(2, '0')}-${String(bs.day).padStart(2, '0')}`
}

/** The layer ids a `layers` value names, in the canonical order; null when it names none of them. */
export function parseLayers(value: string | undefined): LayerId[] | null {
  if (value === undefined) return null
  if (value === 'none') return []
  const named = new Set(value.split(','))
  const ids = LAYER_IDS.filter((id) => named.has(id))
  return ids.length > 0 ? ids : null
}

export function formatLayers(ids: readonly LayerId[]): string {
  return ids.length === 0 ? 'none' : LAYER_IDS.filter((id) => ids.includes(id)).join(',')
}

const text = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined)

export function validateCalendarSearch(raw: Record<string, unknown>): CalendarSearch {
  // `term` is a view of the approved Calendar only (pages/v2/calendar); the router must not drop it on the way there.
  const view = raw.view === 'term' ? (raw.view as CalendarPageView) : CALENDAR_VIEWS.find((v) => v === raw.view)
  const day = text(raw.day)
  const date = text(raw.date)
  const layers = text(raw.layers)
  const parsedLayers = parseLayers(layers)
  return {
    school: text(raw.school),
    view,
    date: parseBsDay(date) ? date : undefined,
    ...(day && ISO_DAY.test(day) && { day }),
    ...(String(raw.all) === '1' && { all: '1' }),
    layers: parsedLayers ? formatLayers(parsedLayers) : undefined,
    lens: isCalendarLens(raw.lens) ? raw.lens : undefined,
    event: text(raw.event),
  }
}
