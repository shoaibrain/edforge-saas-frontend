/**
 * One title rule for a classroom (L-16, S3-20): it is called by its name,
 * "Grade 7 A", on the classroom page, the roll call, every back link and the
 * breadcrumb, on every width. Its grade and class teacher are the subtitle.
 * Never the course alone ("World Around Us") and never one name on the phone
 * and another on the desktop.
 */
import type { SectionLike } from './classroom-rules'
import { classroomName } from './people-insights'

type Named = Pick<SectionLike, 'sectionNumber' | 'courseName'> & { sectionName?: string }

/** The classroom's name: its own name, else its course and section ("Science 7 A"). */
export function classroomTitle(s: Named): string {
  return s.sectionName?.trim() || classroomName(s.courseName, s.sectionNumber)
}

/** A class that keeps the daily register is its grade and section ("Grade 7 B"); any other is called by its name. */
export function sectionTitle(s: Named & { keepsDailyRegister?: boolean; gradeLevel?: string | null }, grade: (code: string) => string): string {
  if (s.keepsDailyRegister && s.gradeLevel && !s.courseName) return [grade(s.gradeLevel), s.sectionNumber].filter(Boolean).join(' ')
  return classroomTitle(s)
}

/**
 * The subtitle: the grade (when the course is in hand) and the class teacher,
 * "Grade 7 · Sita Rai". While the grade is unknown, the subject stands in for
 * it, so the line never reads as a bare name.
 */
export function classroomSubtitle(parts: { grade?: string | null; subject?: string | null; teacher?: string | null }, noTeacher: string): string {
  const lead = parts.grade?.trim() || parts.subject?.trim() || null
  return [lead, parts.teacher?.trim() || noTeacher].filter(Boolean).join(' · ')
}

/** The breadcrumb names the classroom's URL segment the way the page does. */
export function publishClassroomCrumb(sectionId: string, title: string): void {
  if (!sectionId || !title || typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: sectionId, label: title } }))
}
