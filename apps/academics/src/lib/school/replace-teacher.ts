/**
 * Replacing one teacher with another across classrooms: what the classroom's
 * staff becomes. Pure; the dialog sends each result as a dated staff update.
 */
import type { ClassroomPosition, SectionStaff, SectionWave1 } from '../../types/wave1'

export type StaffReplacement =
  | { kind: 'ok'; staff: SectionStaff[]; primaryTeacherId: string | undefined; promoted: boolean }
  | { kind: 'absent' }

/** The classroom's staff, from `staff[]` or, on older classrooms, the teacher ids. */
export function staffOf(section: Partial<Pick<SectionWave1, 'staff' | 'primaryTeacherId' | 'coTeacherIds'>>): SectionStaff[] {
  if (section.staff?.length) return section.staff.map((s) => ({ staffId: s.staffId, classroomPosition: s.classroomPosition }))
  return [
    ...(section.primaryTeacherId ? [{ staffId: section.primaryTeacherId, classroomPosition: 'TeacherOfRecord' as ClassroomPosition }] : []),
    ...(section.coTeacherIds ?? []).map((staffId) => ({ staffId, classroomPosition: 'AssistantTeacher' as ClassroomPosition })),
  ]
}

/**
 * `toId` takes `fromId`'s place with the same classroom position. When `toId`
 * is already on the classroom, `fromId` is removed and, if `fromId` was the
 * teacher of record, `toId` becomes it (`promoted`).
 */
export function replaceTeacherInStaff(staff: readonly SectionStaff[], fromId: string, toId: string): StaffReplacement {
  const leaving = staff.filter((s) => s.staffId === fromId)
  if (leaving.length === 0 || fromId === toId) return { kind: 'absent' }
  const wasOfRecord = leaving.some((s) => s.classroomPosition === 'TeacherOfRecord')
  const alreadyHere = staff.some((s) => s.staffId === toId)
  let next: SectionStaff[]
  let promoted = false
  if (alreadyHere) {
    next = staff.filter((s) => s.staffId !== fromId)
    if (wasOfRecord) {
      next = next.map((s) => (s.staffId === toId ? { ...s, classroomPosition: 'TeacherOfRecord' as const } : s))
      promoted = true
    }
  } else {
    const seen = new Set<string>()
    next = []
    for (const s of staff) {
      const id = s.staffId === fromId ? toId : s.staffId
      const key = `${id}|${s.classroomPosition}`
      if (seen.has(key)) continue
      seen.add(key)
      next.push({ staffId: id, classroomPosition: s.classroomPosition })
    }
  }
  return {
    kind: 'ok',
    staff: next,
    primaryTeacherId: next.find((s) => s.classroomPosition === 'TeacherOfRecord')?.staffId,
    promoted,
  }
}

export interface ReplaceResult {
  sectionId: string
  ok: boolean
  /** The server's refusal code or message, when not ok. */
  reason?: string
}
