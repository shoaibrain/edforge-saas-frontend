/**
 * What a quick look says about an item (CL-5): when, where, who, the status
 * word for whoever acts on it, one sentence and the next step. The feed already
 * decided what this viewer may read, so an item with no status shows none.
 */
import type { CalendarItem, StatusTone } from './feed'
import type { KindRegistry } from './kinds'
import { periodAt } from './schedule'
import type { BellPeriod } from './week-layout'
import { keepTogether } from './words'

export interface QuickLookFact {
  /** Tells apart two facts with one label (a day's two class activities). */
  id?: string
  /** Puts this kind's mark before the label. */
  kind?: string
  label: string
  value: string
  tone?: StatusTone
}

/** A page may build one itself for something that is no item, such as a lesson. */
export interface QuickLookModel {
  id: string
  kind: string
  title: string
  /** "Thursday, February 11, 2027". */
  when: string
  /** "9:30 AM to 11:30 AM · Period 1". */
  time: string
  facts: readonly QuickLookFact[]
  say?: string
  fromOrganization?: boolean
}

export interface QuickLookWords {
  where: string
  who: string
  status: string
  setBy: string
  organization: (schools?: number) => string
  organizationOnly: string
  allDay: string
  beforeSchool: string
  afterSchool: string
  span: (from: string, to: string) => string
}

export const QUICK_LOOK_WORDS: QuickLookWords = {
  where: 'Where',
  who: 'Who',
  status: 'Status',
  setBy: 'Set by',
  organization: (schools) => (schools === undefined ? 'The organization' : `The organization, for all ${schools} schools`),
  organizationOnly: 'Only the organization can move it.',
  allDay: 'All day',
  beforeSchool: 'Before school',
  afterSchool: 'After school',
  span: (from, to) => `${from} to ${to}`,
}

export interface QuickLookOptions {
  kinds: KindRegistry
  bell?: readonly BellPeriod[]
  /** One day, or a run of them, with the year where the school writes it. */
  formatDays: (start: string, end?: string) => string
  formatTime: (minute: number) => string
  /** For an item set by the organization: how many schools it covers, and whether this viewer may change it for them. */
  organization?: { schools?: number; mayChange?: boolean }
  words?: QuickLookWords
}

export function quickLookOf(item: CalendarItem, { kinds, bell = [], formatDays, formatTime, organization, words = QUICK_LOOK_WORDS }: QuickLookOptions): QuickLookModel {
  const facts: QuickLookFact[] = []
  if (item.fromOrganization) facts.push({ label: words.setBy, value: words.organization(organization?.schools) })
  if (item.where) facts.push({ label: words.where, value: keepTogether(item.where) })
  if (item.who) facts.push({ label: kinds.get(item.kind)?.whoWord ?? words.who, value: keepTogether(item.who) })
  if (item.status) facts.push({ label: words.status, value: item.status.word, ...(item.status.tone && { tone: item.status.tone }) })
  const say = [item.say && keepTogether(item.say), item.fromOrganization && !organization?.mayChange && words.organizationOnly].filter(Boolean).join(' ')
  return {
    id: item.id,
    kind: item.kind,
    title: keepTogether(item.title),
    when: formatDays(item.start, item.end),
    time: timeOf(item, bell, formatTime, words),
    facts,
    ...(say && { say }),
    ...(item.fromOrganization && { fromOrganization: true }),
  }
}

function timeOf(item: CalendarItem, bell: readonly BellPeriod[], formatTime: (minute: number) => string, words: QuickLookWords): string {
  if (item.startMinute === undefined) return words.allDay
  const start = formatTime(item.startMinute)
  const span = item.endMinute === undefined ? start : words.span(start, formatTime(item.endMinute))
  const at = periodAt(item.startMinute, bell)
  const period = at === 'before' ? words.beforeSchool : at === 'after' ? words.afterSchool : at?.name
  return period ? `${span} · ${period}` : span
}
