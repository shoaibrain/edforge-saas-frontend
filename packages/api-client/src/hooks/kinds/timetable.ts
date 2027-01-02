/**
 * The timetable: which class meets when, in which room, with whom, and who is
 * covering. Read from the sections route, so it has no feature switch of its own.
 */
import type { SectionAttentionResponseDto, SectionTimetableRangeResponseDto, SectionTimetableResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../../index'
import { given, metaFor, useKindRead, type Access, type Id } from './read'

const SECTIONS = '/academics/sections'
const PAGE = 500

/** Whose day it is: exactly one of these. */
export type TimetableOf = { mine: true } | { staffId: string } | { studentId: string } | { sectionId: string } | { classOf: string }
export type TimetableScope = 'me' | 'classes' | 'school'

export const timetableKeys = {
  all: ['sections', 'timetable'] as const,
  day: (schoolId: Id, whose: TimetableOf, date: string, role?: string) => ['sections', 'timetable', schoolId, 'day', date, whose, role ?? null] as const,
  school: (schoolId: Id, date: string, coverNeeded: boolean) => ['sections', 'timetable', schoolId, 'school', date, coverNeeded] as const,
  range: (schoolId: Id, scope: TimetableScope, from: string, to: string, role?: string) => ['sections', 'timetable', schoolId, 'range', scope, from, to, role ?? null] as const,
  attention: (schoolId: Id, date?: string) => ['sections', 'attention', schoolId, date ?? null] as const,
}

/** Reads to the last page: a count over half a day's periods would be wrong. */
async function everyPage<Page extends { nextCursor?: string }>(read: (cursor?: string) => Promise<Page>, join: (whole: Page, next: Page) => Page): Promise<Page> {
  let whole = await read()
  while (whole.nextCursor) {
    const cursor = whole.nextCursor
    const next = await read(cursor)
    if (next.nextCursor === cursor) throw new Error('The timetable read did not move to its next page')
    whole = { ...join(whole, next), nextCursor: next.nextCursor }
  }
  return whole
}

/** One day for one person, student or class, in period order. */
export function useTimetable(schoolId: Id, whose: TimetableOf, date: string, { canRead, role }: Access = {}) {
  const who = 'mine' in whose ? { teacher: 'me' } : whose
  return useKindRead({
    queryKey: timetableKeys.day(schoolId, whose, date, role),
    fetch: () => apiGet<SectionTimetableResponseDto>(SECTIONS, { schoolId, view: 'timetable', date, ...who }, metaFor(role)),
    ready: !!schoolId && !!date, canRead,
  })
}

/**
 * The whole school's day. `cover` is who stands in; `coverNeeded` is a period
 * whose teacher has approved leave and nobody stands in. Neither knows who has
 * arrived. With `coverUnavailable` the server could not read leave, so say
 * cover is unknown, never that there is none.
 */
export function useSchoolTimetable(schoolId: Id, date: string, { coverNeeded = false, canRead }: Access & { coverNeeded?: boolean } = {}) {
  return useKindRead({
    queryKey: timetableKeys.school(schoolId, date, coverNeeded),
    fetch: () =>
      everyPage(
        (cursor) => apiGet<SectionTimetableResponseDto>(SECTIONS, given({ schoolId, view: 'timetable', date, scope: 'school', cover: coverNeeded ? 'needed' : undefined, limit: PAGE, cursor }), metaFor()),
        (whole, next) => ({ ...whole, periods: [...whole.periods, ...next.periods], coverUnavailable: whole.coverUnavailable ?? next.coverUnavailable }),
      ),
    ready: !!schoolId && !!date, canRead,
  })
}

/** Every meeting between two days, for a week or month. The server takes at most 92 days. */
export function useTimetableRange(schoolId: Id, scope: TimetableScope, { from, to }: { from: string; to: string }, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: timetableKeys.range(schoolId, scope, from, to, role),
    fetch: () =>
      everyPage(
        (cursor) => apiGet<SectionTimetableRangeResponseDto>(SECTIONS, given({ schoolId, view: 'timetable', from, to, scope, cursor }), metaFor(role)),
        (whole, next) => ({ ...whole, items: [...whole.items, ...next.items], nonSchoolDates: [...whole.nonSchoolDates, ...next.nonSchoolDates] }),
      ),
    ready: !!schoolId && !!from && !!to, canRead,
  })
}

/** What still needs setting up: classes with no teacher, clashes, exams soon with no papers. */
export function useSetupAttention(schoolId: Id, { date, canRead }: Access & { date?: string } = {}) {
  return useKindRead({
    queryKey: timetableKeys.attention(schoolId, date),
    fetch: () => apiGet<SectionAttentionResponseDto>(SECTIONS, given({ schoolId, view: 'attention', date }), metaFor()),
    ready: !!schoolId, canRead,
  })
}
