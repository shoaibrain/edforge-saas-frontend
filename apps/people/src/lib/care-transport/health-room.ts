/** What the health room page says, worked out from the server's reads. */
import type { HealthAction, HealthNext, HealthPlace, HealthReason, HealthRoomSetup, HealthVisitDetail, HealthVisitSummary, MedicineDueItem } from '@edforge/api-client/hooks'

type Say = (key: string, params?: Record<string, unknown>) => string

export const firstName = (name: string): string => name.split(' ')[0] ?? name

export const minutesSince = (from: string, now: number): number => Math.max(0, Math.floor((now - Date.parse(from)) / 60_000))

/** The list carries reasons only for the nurse, so a row is narrowed before it reads one. */
export const hasDetail = (visit: HealthVisitSummary): visit is HealthVisitDetail => 'why' in visit

export interface Written {
  why?: HealthReason
  note: string
  done: readonly HealthAction[]
  then?: HealthNext
}

/** The words the family gets, shown on the sheet exactly as they are sent. */
export function familyMessage(t: Say, language: string, first: string, time: string, written: Required<Pick<Written, 'why' | 'then'>> & Written): string {
  const why = written.note.trim() || t(`health.why.${written.why}`).toLocaleLowerCase(language)
  const done = new Intl.ListFormat(language, { type: 'conjunction' }).format(written.done.map((a) => t(`health.action.${a}`).toLocaleLowerCase(language)))
  return [
    t('health.message.came', { name: first, time, why }),
    written.done.length ? t('health.message.done', { list: done }) : null,
    t(`health.message.${written.then}`, { name: first }),
  ]
    .filter(Boolean)
    .join(' ')
}

/** A dose not yet given whose time has come, in the school's own clock ("HH:MM"). */
export const isDoseDue = (item: MedicineDueItem, clock: string): boolean => !!item.dueTime && item.given.length === 0 && item.dueTime <= clock

export const schoolClock = (now: number, timeZone?: string): string =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(now)

/** "16:30" as the reader writes a time. */
export function dueLabel(dueTime: string, language: string): string {
  return new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`2000-01-01T${dueTime}:00Z`))
}

export const placeKey = (place: HealthPlace): string => `${place.kind}:${place.number}`

/** The room's places in the order they are drawn: beds, then chairs. */
export const placesOf = (room: HealthRoomSetup): HealthPlace[] => [
  ...Array.from({ length: room.beds }, (_, i): HealthPlace => ({ kind: 'bed', number: i + 1 })),
  ...Array.from({ length: room.chairs }, (_, i): HealthPlace => ({ kind: 'chair', number: i + 1 })),
]

/** The server keeps Celsius; a US school reads and writes Fahrenheit. */
export const usesFahrenheit = (locale?: string): boolean => locale === 'en-US'

export const shownDegrees = (celsius: number, fahrenheit: boolean): string => `${(fahrenheit ? (celsius * 9) / 5 + 32 : celsius).toFixed(1)}°`

/** What was typed, in Celsius; `undefined` when it is not a body temperature the server takes (30 to 45 °C). */
export function typedCelsius(typed: string, fahrenheit: boolean): number | undefined {
  const n = Number(typed.trim().replace(',', '.'))
  if (!typed.trim() || !Number.isFinite(n)) return undefined
  const celsius = Math.round((fahrenheit ? ((n - 32) * 5) / 9 : n) * 100) / 100
  return celsius >= 30 && celsius <= 45 ? celsius : undefined
}
