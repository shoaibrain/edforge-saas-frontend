/**
 * The three schools of the organization as All schools draws them
 * (modules/shell/_source/screens/schools__all-schools.js): each school's students, attendance this
 * morning, fees this year and what waits. The other screens read Alder Ridge from its own fixtures.
 *
 * Test only: never import this from application code.
 */
import type { ApprovalInboxItemDto, ApprovalInboxResponseDto, AttendanceOverviewResponseDto, SectionsSummaryResponseDto } from '@aibrains/shared-types'
import { SAMPLE } from '.'
import { attendanceOverview, sectionsSummary } from './day'

export interface GroupSchool {
  id: string
  /** Students per classroom, and the classrooms that have not taken attendance, by name. */
  classrooms: number
  students: number
  notTaken: readonly string[]
  /** Students marked this morning, and the share of them in. */
  marked: number
  rate: number
  billed: number
  collected: number
  staffLeave: number
  studentLeave: number
}

const [quarry, fenwick] = SAMPLE.otherSchools

export const GROUP: readonly GroupSchool[] = [
  { id: quarry!.id, classrooms: 22, students: 612, notTaken: ['Grade 11 A', 'Grade 11 B'], marked: 598, rate: 88, billed: 9_120_000, collected: 5_840_000, staffLeave: 0, studentLeave: 0 },
  { id: SAMPLE.school.id, classrooms: 26, students: 438, notTaken: [], marked: 438, rate: 94.1, billed: 1_400_000, collected: 994_000, staffLeave: 3, studentLeave: 5 },
  { id: fenwick!.id, classrooms: 20, students: 540, notTaken: [], marked: 540, rate: 96, billed: 9_080_000, collected: 7_446_000, staffLeave: 0, studentLeave: 0 },
]

export const groupSchool = (id: string | null | undefined): GroupSchool | undefined => GROUP.find((s) => s.id === id)

interface Room {
  sectionId: string
  sectionName: string
  gradeLevel: string
  studentCount: number
  recordedCount: number
}

/** The school's classrooms: the ones still to mark are small, the others share its marked students. */
function rooms(s: GroupSchool, everyTaken: boolean): Room[] {
  const named = s.notTaken.map((sectionName) => ({ sectionName, gradeLevel: '11', studentCount: (s.students - s.marked) / s.notTaken.length }))
  const rest = s.classrooms - named.length
  const left = s.students - named.reduce((sum, r) => sum + r.studentCount, 0)
  const others = Array.from({ length: rest }, (_, i) => {
    const grade = SAMPLE.school.gradeLevels[i % SAMPLE.school.gradeLevels.length]!
    const name = `Grade ${grade} ${i < SAMPLE.school.gradeLevels.length ? 'A' : 'B'}`
    return { sectionName: name, gradeLevel: grade, studentCount: Math.floor(left / rest) + (i < left % rest ? 1 : 0) }
  })
  return [...named, ...others].map((r, i) => ({
    ...r,
    sectionId: `${s.id}-room-${i + 1}`,
    recordedCount: everyTaken || i >= named.length ? r.studentCount : 0,
  }))
}

export function groupOverview(s: GroupSchool, { everyTaken = false } = {}): AttendanceOverviewResponseDto {
  const base = attendanceOverview()
  const marked = everyTaken ? s.students : s.marked
  const present = Math.round((marked * s.rate) / 100)
  const all = rooms(s, everyTaken)
  return {
    ...base,
    todaySummary: { ...base.todaySummary!, schoolId: s.id, totalStudents: s.students, totalRecorded: marked, present, absent: marked - present, late: 0, attendanceRate: Math.round((present / s.students) * 1000) / 10, markedRate: s.rate, byGradeLevel: {} },
    sectionCompletion: {
      totalSections: all.length,
      sectionsWithAttendance: all.filter((r) => r.recordedCount > 0).length,
      sections: all.map((r) => ({ sectionId: r.sectionId, sectionNumber: r.sectionName, courseName: '', studentCount: r.studentCount, recordedCount: r.recordedCount, isComplete: r.recordedCount > 0, meetsToday: true, keepsDailyRegister: true, expected: true })),
    },
  }
}

export function groupSections(s: GroupSchool): SectionsSummaryResponseDto {
  const base = sectionsSummary()
  return {
    ...base,
    schoolId: s.id,
    items: rooms(s, false).map((r) => ({
      sectionId: r.sectionId,
      sectionName: r.sectionName,
      sectionNumber: r.sectionName,
      gradeLevel: r.gradeLevel,
      studentCount: r.studentCount,
      attendance: r.recordedCount ? { recordedCount: r.recordedCount, byStatus: { present: r.recordedCount }, state: 'complete' as const } : { recordedCount: 0, byStatus: {}, state: 'not_started' as const },
      gradebook: null,
    })),
  }
}

/** The school year's fee totals, none of it late. */
export function groupMoney(s: GroupSchool) {
  const outstanding = s.billed - s.collected
  return { totalInvoiced: s.billed, totalCollected: s.collected, outstanding, agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: outstanding }], invoicesByStatus: { overdue: 0 }, overdue: 0, recentPayments: [], truncated: false }
}

/** What waits for a decision at the school, the oldest two days old. */
export function groupInbox(s: GroupSchool | undefined, schoolId: string): ApprovalInboxResponseDto {
  const since = (i: number) => (i === 0 ? '2027-02-08T16:00:00.000Z' : '2027-02-09T16:00:00.000Z')
  const act = (path: string) => ({ method: 'POST' as const, path })
  const staff: ApprovalInboxItemDto[] = Array.from({ length: s?.staffLeave ?? 0 }, (_, i) => {
    const p = SAMPLE.staff[i]!
    return { kind: 'staff_leave', id: `leave-${i}`, title: `${p.firstName} ${p.lastName}`, since: since(i), approve: act(`/staff/${p.id}/leave/leave-${i}/approve`), reject: act(`/staff/${p.id}/leave/leave-${i}/reject`), staffLeave: { staffId: p.id, staffName: `${p.firstName} ${p.lastName}`, leaveType: 'personal', startDate: '2027-02-12', endDate: '2027-02-12', totalDays: 1 } }
  })
  const students: ApprovalInboxItemDto[] = Array.from({ length: s?.studentLeave ?? 0 }, (_, i) => {
    const p = SAMPLE.students[i]!
    const path = `/academics/schools/${schoolId}/student-leave/student-leave-${i}/decision`
    return { kind: 'student_leave', id: `student-leave-${i}`, title: `${p.firstName} ${p.lastName}`, since: since(i + 1), approve: act(path), reject: act(path), studentLeave: { studentId: p.id, studentName: `${p.firstName} ${p.lastName}`, category: 'family', fromDate: '2027-02-12', toDate: '2027-02-12', days: 1, requestedVia: 'guardian' } }
  })
  const items = [...staff, ...students]
  return { schoolId, total: items.length, counts: { staff_leave: staff.length, student_leave: students.length, results_publish: 0, guardian_form: 0, finance: 0 }, items, unavailable: [] }
}
