/**
 * Who has each class of the people who aren't in today, from the whole school's timetable
 * (GET /academics/sections?view=timetable&scope=school): `cover` is the substitute named on
 * approved leave, `coverNeeded` a class whose teachers are all on leave with nobody named.
 * The timetable doesn't know who has arrived, so a class whose teachers are all out (`isOut`)
 * and that hasn't ended counts as needing a cover too.
 */
import type { SectionTimetableResponseDto, TimetablePeriodDto } from '@aibrains/shared-types'

export interface CoveredClass {
  sectionId: string
  /** "5 A" */
  label: string
  subject: string | null
  by: string
}

export interface UncoveredClass {
  sectionId: string
  classPeriodId: string
  label: string
  subject: string | null
  period: string | null
  room: string | null
}

export interface StaffCover {
  covered: CoveredClass[]
  uncovered: UncoveredClass[]
  /** Whether the person has any class today. */
  teaches: boolean
  /** Whether the person has any classroom this year; undefined when the classrooms weren't read. */
  hasClassrooms?: boolean
}

export interface CoverOptions {
  /** The class's short name ("6 A"); the period's own section name when unknown. */
  labelOf: (period: TimetablePeriodDto) => string
  /** The school's clock, HH:MM: a class that has ended no longer needs a cover. */
  now: string
  /** On leave or marked absent; once the day has started and been marked, also someone not in yet. */
  isOut: (staffId: string) => boolean
  /** A substitute's name when the timetable leaves it out. */
  nameOf?: (staffId: string) => string | undefined
  /** Passed through to the result. */
  hasClassrooms?: boolean
}

const staffOf = (p: TimetablePeriodDto) => p.staff ?? []
const absentOf = (p: TimetablePeriodDto) => p.cover?.absentStaffId ?? p.coverNeeded?.absentStaffId ?? staffOf(p)[0]?.staffId

/** One person's classes today. Undefined while the timetable is unknown, or when the server could not read leave. */
export function staffCoverOf(day: SectionTimetableResponseDto | undefined, staffId: string, o: CoverOptions): StaffCover | undefined {
  // A read that isn't the timetable (no periods) says nothing about cover.
  if (!day || day.coverUnavailable || !Array.isArray(day.periods)) return undefined
  const covered: CoveredClass[] = []
  const uncovered: UncoveredClass[] = []
  let teaches = false
  for (const p of day.periods) {
    const theirs = staffOf(p).some((s) => s.staffId === staffId) || absentOf(p) === staffId
    if (!theirs) continue
    teaches = true
    if (p.cover) {
      if (absentOf(p) !== staffId) continue
      const by = p.cover.substituteName ?? o.nameOf?.(p.cover.substituteStaffId)
      if (by && !covered.some((c) => c.sectionId === p.sectionId && c.by === by)) covered.push({ sectionId: p.sectionId, label: o.labelOf(p), subject: p.courseName, by })
      continue
    }
    const nobody = p.coverNeeded ? p.coverNeeded.absentStaffId === staffId : staffOf(p).length > 0 && staffOf(p).every((s) => o.isOut(s.staffId)) && absentOf(p) === staffId
    if (nobody && (!p.endTime || p.endTime > o.now)) {
      uncovered.push({ sectionId: p.sectionId, classPeriodId: p.classPeriodId, label: o.labelOf(p), subject: p.courseName, period: p.periodName, room: p.room })
    }
  }
  return { covered, uncovered, teaches, hasClassrooms: o.hasClassrooms }
}

/** Every class still without a cover today, across the people given, in the order given. */
export function uncoveredToday(covers: ReadonlyArray<StaffCover | undefined>): UncoveredClass[] {
  return covers.flatMap((c) => c?.uncovered ?? [])
}

/** Covered classes grouped by who has them, in the order they first appear. */
export function coversBySubstitute(covered: readonly CoveredClass[]): Array<{ by: string; classes: CoveredClass[] }> {
  const out: Array<{ by: string; classes: CoveredClass[] }> = []
  for (const c of covered) {
    const g = out.find((x) => x.by === c.by)
    if (g) g.classes.push(c)
    else out.push({ by: c.by, classes: [c] })
  }
  return out
}
