/**
 * The parent-teacher meetings of Thursday, Feb 11, as the school's story tells them: Grades 8 to 12,
 * 1:00 to 4:00 PM, Claire Greene in Room 203 with 14 of 8 B's 17 families booked and the Carters not.
 * Made up, because no screen says: who the other two are, which family has which time, and when they
 * booked. No other teacher's times are drawn, so none are here.
 *
 * Test only: never import this from application code.
 */
import type { PtmListDto, PtmResponseDto, PtmSlotResponseDto } from '@aibrains/shared-types'
import { SAMPLE, classByKey, name, relatedId, samplePersona, sampleStudent, sessionPersona, studentsOf } from '.'

const LEADS = ['TenantAdmin', 'Principal', 'VicePrincipal', 'Staff']
const NOT_BOOKED = ['Ethan Carter', 'Damian Collins', 'Isaac Powell']
const FREE = [3, 6, 8, 11]
const SET_ON = '2027-02-01T15:00:00.000Z'
const teacher = samplePersona('teacher')
const room = classByKey('8B').room

export const MEETING_DAY: PtmResponseDto = {
  ptmId: relatedId(SAMPLE.school.id, 'ae000000'), schoolId: SAMPLE.school.id, title: 'Parent-teacher meetings, Grades 8 to 12', date: '2027-02-11', gradeLevels: ['8', '9', '10', '11', '12'],
  status: 'open', createdBy: samplePersona('admin').userId, createdAt: SET_ON, updatedAt: SET_ON, version: 1,
}

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** Claire Greene's eighteen ten-minute times. A new list each call, so one test's booking never reaches another. */
export function meetingTimes(): PtmSlotResponseDto[] {
  const booked = studentsOf(classByKey('8B')).filter((s) => !NOT_BOOKED.includes(name(s)))
  return Array.from({ length: 18 }, (_, i) => {
    const startTime = clock(13 * 60 + i * 10)
    const student = FREE.includes(i) ? undefined : booked.shift()
    return {
      slotId: `${teacher.userId}~${startTime.replace(':', '')}`, ptmId: MEETING_DAY.ptmId, teacherUserId: teacher.userId, startTime, endTime: clock(13 * 60 + i * 10 + 10), location: room,
      booked: !!student, ...(student && { bookedStudentId: student.id, bookedAt: SET_ON }), version: student ? 2 : 1,
    }
  })
}

/** Who asks, as the server sorts them: the office and leaders, other staff, or a family with its children. */
function caller(persona?: string) {
  if (!persona || persona === 'visitor') return { lead: true, children: undefined }
  const { persona: me, schoolRole, isAdmin } = sessionPersona(persona)
  if (schoolRole === 'Student') return { lead: false, children: me.studentId ? [me.studentId] : [] }
  if (schoolRole === 'Parent') return { lead: false, children: SAMPLE.families.find((f) => f.guardians.some((g) => g.id === me.guardianId))?.studentIds ?? [] }
  return { lead: isAdmin || LEADS.includes(schoolRole ?? ''), children: undefined }
}

const meantFor = (studentId: string) => !!MEETING_DAY.gradeLevels?.includes(sampleStudent(studentId).gradeLevel)

export function meetingDays(persona: string | undefined, from: string): PtmListDto {
  const { children } = caller(persona)
  return { items: MEETING_DAY.date >= from && (!children || children.some(meantFor)) ? [MEETING_DAY] : [] }
}

/** A family learns that a time is taken, and by whom only when it is their own child. */
export function timeFor(time: PtmSlotResponseDto, persona?: string): PtmSlotResponseDto {
  const { children } = caller(persona)
  if (!children || (time.bookedStudentId && children.includes(time.bookedStudentId))) return time
  const { bookedStudentId: _who, bookedAt: _when, ...rest } = time
  return rest
}

/** Whether they may book for this student: a guardian for their own child in these grades, or the office and leaders for anyone. */
export function mayBook(persona: string | undefined, studentId: string): boolean {
  const { lead, children } = caller(persona)
  return lead || (persona === 'parent' && !!children?.includes(studentId) && meantFor(studentId))
}

/** Whether they may give this time back: its family, its teacher, or the office and leaders. */
export function mayCancel(persona: string | undefined, time: PtmSlotResponseDto): boolean {
  const { lead, children } = caller(persona)
  if (lead) return true
  if (children) return persona === 'parent' && !!time.bookedStudentId && children.includes(time.bookedStudentId)
  return !!persona && samplePersona(persona).userId === time.teacherUserId
}
