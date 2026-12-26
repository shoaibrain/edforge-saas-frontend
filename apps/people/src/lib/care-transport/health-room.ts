/** What the health room page says, worked out from the server's reads. */
import type { HealthAction, HealthNext, HealthReason, HealthVisitDetail, HealthVisitSummary, MedicineDueItem } from '@edforge/api-client/hooks'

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
