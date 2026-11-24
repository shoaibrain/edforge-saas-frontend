/**
 * The display name of one staff member, student, course or classroom, read by
 * id. Settings → Audit trail names whom an entry is about with these; the
 * audit rows themselves carry ids only. Null when the record has no name.
 */

import type { CourseResponseDto, SectionResponseDto, StaffResponseDto, StudentResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'
import type { RecordRef } from '@/lib/audit-subjects'

const joined = (...parts: Array<string | undefined>) => parts.filter(Boolean).join(' ') || null

/** GET /staff/{staffId}: the full record or the directory view, both with the name. */
export async function getStaffName(staffId: string): Promise<string | null> {
  const staff = await apiGet<Pick<StaffResponseDto, 'firstName' | 'lastSurname'>>(`/staff/${encodeURIComponent(staffId)}`)
  return joined(staff?.firstName, staff?.lastSurname)
}

/** GET /academics/students/{studentId}?schoolId=: a student who left the school still resolves there. */
export async function getStudentName(studentId: string, schoolId?: string): Promise<string | null> {
  const student = await apiGet<Pick<StudentResponseDto, 'fullName' | 'firstName' | 'lastName'>>(
    `/academics/students/${encodeURIComponent(studentId)}`,
    schoolId ? { schoolId } : undefined,
  )
  return student?.fullName || joined(student?.firstName, student?.lastName)
}

/** GET /academics/courses/{courseId}?schoolId= */
export async function getCourseName(courseId: string, schoolId: string): Promise<string | null> {
  const course = await apiGet<Pick<CourseResponseDto, 'courseName'>>(`/academics/courses/${encodeURIComponent(courseId)}`, { schoolId })
  return course?.courseName || null
}

/** GET /academics/sections/{sectionId}?schoolId=: the classroom's name, else its number and course. */
export async function getSectionName(sectionId: string, schoolId: string): Promise<string | null> {
  const section = await apiGet<Pick<SectionResponseDto, 'sectionName' | 'sectionNumber' | 'courseName'>>(
    `/academics/sections/${encodeURIComponent(sectionId)}`,
    { schoolId },
  )
  return section?.sectionName || joined(section?.sectionNumber, section?.courseName)
}

export async function getRecordName(ref: RecordRef): Promise<string | null> {
  switch (ref.kind) {
    case 'staff':
      return getStaffName(ref.id)
    case 'student':
      return getStudentName(ref.id, ref.schoolId)
    case 'course':
      return ref.schoolId ? getCourseName(ref.id, ref.schoolId) : null
    case 'section':
      return ref.schoolId ? getSectionName(ref.id, ref.schoolId) : null
  }
}
