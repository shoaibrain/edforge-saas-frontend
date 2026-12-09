/**
 * Today's "Students to follow up" (#1628 R4B-3): the students marked absent
 * or late today, once each, with the guardian to call. A school that takes
 * attendance per period has a record per class; a student absent from any
 * counts as absent, else late. Absent first, then by name.
 */
import type { AttendanceListItemDto, GuardianContactDto } from '@aibrains/shared-types'

export interface FollowUp {
  studentId: string
  name: string
  status: 'absent' | 'late'
  /** The classrooms the records name, in order seen. */
  classrooms: string[]
  /** The guardian to call; null when the student has none on file, undefined from a server that does not send it. */
  contact: GuardianContactDto | null | undefined
}

const LATE = new Set(['late', 'tardy'])

export function followUps(items: readonly AttendanceListItemDto[]): FollowUp[] {
  const out = new Map<string, FollowUp>()
  for (const r of items) {
    const status = r.status === 'absent' ? 'absent' : LATE.has(r.status) ? 'late' : null
    if (!status) continue
    const room = r.classroomName ?? r.courseName
    const seen = out.get(r.studentId)
    if (seen) {
      if (status === 'absent') seen.status = 'absent'
      if (room && !seen.classrooms.includes(room)) seen.classrooms.push(room)
      if (seen.contact === undefined && r.guardianContact !== undefined) seen.contact = r.guardianContact
      continue
    }
    out.set(r.studentId, {
      studentId: r.studentId,
      name: r.studentName || r.studentNumber || r.studentId,
      status,
      classrooms: room ? [room] : [],
      contact: r.guardianContact,
    })
  }
  return [...out.values()].sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'absent' ? -1 : 1))
}

/** The digits (and a leading +) a tel: link dials; null when there are none. */
export function dialable(phone: string | null | undefined): string | null {
  const tel = phone?.replace(/[^\d+]/g, '') ?? ''
  return /\d/.test(tel) ? tel : null
}
