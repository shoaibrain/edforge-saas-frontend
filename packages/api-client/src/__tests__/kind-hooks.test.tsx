/**
 * Every hook per kind, one row each: what it asks the server and what it sends.
 * With EDFORGE_API_SPEC set to the backend's tenant-api-prod.json, each row's
 * method and path must also be one the deployed server has.
 */
import { readFileSync } from 'node:fs'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const OVERVIEW = { todaySummary: { totalRecorded: 436, absent: 24, excused: 0, late: 6 }, sectionCompletion: { sections: [] } }
const calls: { method: string; url: string; params?: unknown; body?: unknown; role?: string }[] = []
let days: { studentId: string; sectionId: string; date: string }[] = []
let refuse: ((url: string) => number | undefined) | undefined
vi.mock('../index', () => {
  type Config = { params?: unknown; meta?: { roleContext?: string } }
  const record = (method: string, url: string, rest: { params?: unknown; body?: unknown }, config?: Config) => {
    calls.push({ method, url, ...rest, role: config?.meta?.roleContext })
    const status = refuse?.(url)
    if (status) return Promise.reject(Object.assign(new Error('Refused'), { response: { status, data: {} } }))
    if (url.startsWith('/academics/section-attendance/student/')) return Promise.resolve(days)
    return Promise.resolve({ items: [], hasMore: false, ...(url.endsWith('/overview') ? OVERVIEW : {}) })
  }
  const sends = (method: string) => (url: string, body: unknown, config?: Config) => record(method, url, { body }, config)
  return {
    apiGet: (url: string, params: unknown, config?: Config) => record('GET', url, { params }, config),
    apiPost: sends('POST'),
    apiPut: sends('PUT'),
    apiPatch: sends('PATCH'),
    apiDelete: (url: string, config?: Config) => record('DELETE', url, { params: config?.params }, config),
  }
})

import { FEATURE_KEYS, featureSwitchesKey } from '../features'
import * as kinds from '../hooks/kinds'
import { useAttendanceToday } from '../hooks/useCounts'

const S = 's1'
const Y = 'y1'
const DAY = '2027-02-10'
const week = { from: '2027-02-08', to: '2027-02-12' }
const night = { date: DAY, session: 'night' } as const
const school = `/academics/schools/${S}`

type Call = [method: string, url: string, sent?: unknown]
type Loose = { mutateAsync: (input: never) => Promise<unknown> }
interface Row {
  hook: string
  use: () => unknown
  input?: unknown
  call: Call
}
const read = (hook: keyof typeof kinds, use: () => unknown, url: string, params?: object): Row => ({ hook, use, call: ['GET', url, params] })
const write = (hook: keyof typeof kinds, use: () => unknown, input: unknown, ...call: Call): Row => ({ hook, use, input: input ?? null, call })

const healthRoom = [
  read('useHealthDay', () => kinds.useHealthDay(S), '/academics/health-room', { schoolId: S }),
  read('useMedicineDue', () => kinds.useMedicineDue(S), '/academics/health-room/medicine', { schoolId: S }),
  read('useHealthVisit', () => kinds.useHealthVisit(S, 'v1'), '/academics/health-room/visits/v1', { schoolId: S }),
  write('useRecordVisit', () => kinds.useRecordVisit(S), { studentId: 'st1' }, 'POST', '/academics/health-room/visits', { schoolId: S, studentId: 'st1' }),
  write('useUpdateVisit', () => kinds.useUpdateVisit(S), { visitId: 'v1', why: 'injury' }, 'PATCH', '/academics/health-room/visits/v1', { schoolId: S, why: 'injury' }),
  write('useSetHealthRoom', () => kinds.useSetHealthRoom(S), { beds: 2, chairs: 1 }, 'PUT', '/academics/health-room/room', { schoolId: S, beds: 2, chairs: 1 }),
  write('useGiveDose', () => kinds.useGiveDose(S), { orderId: 'o1', studentId: 'st1' }, 'POST', '/academics/health-room/orders/o1/doses', { schoolId: S, studentId: 'st1' }),
]

const student = [
  read('useStudentList', () => kinds.useStudentList(S, { search: 'eth', gradeLevel: '7', include: ['sections', 'attendanceRate'] }), '/academics/students', { schoolId: S, search: 'eth', gradeLevel: '7', include: 'sections,attendanceRate', total: true }),
  read('useStudentRecord', () => kinds.useStudentRecord(S, 'st1'), '/academics/students/st1', { schoolId: S }),
  read('useStudentProfile', () => kinds.useStudentProfile(S, 'st1'), '/academics/students/st1/profile', { schoolId: S }),
  read('useStudentFamilyView', () => kinds.useStudentFamilyView(S, 'st1'), '/academics/students/st1/family', { schoolId: S }),
  read('useStudentClasses', () => kinds.useStudentClasses(S, 'st1', Y), '/academics/students/st1/sections', { schoolId: S, academicYearId: Y }),
  read('useStudentAttendanceSummary', () => kinds.useStudentAttendanceSummary(S, 'st1', Y), '/academics/students/st1/attendance/summary', { schoolId: S, academicYearId: Y }),
  read('useDuplicateStudents', () => kinds.useDuplicateStudents(S), '/academics/students/duplicate-candidates', { schoolId: S }),
  write('useSaveStudent', () => kinds.useSaveStudent(S), { studentId: 'st1', firstName: 'Ethan' }, 'PATCH', '/academics/students/st1?schoolId=s1', { firstName: 'Ethan' }),
  write('useSaveStudentDescriptors', () => kinds.useSaveStudentDescriptors(S), { studentId: 'st1', sex: 'Male' }, 'PATCH', '/academics/students/st1/descriptors?schoolId=s1', { sex: 'Male' }),
  write('useGiveStudentLogin', () => kinds.useGiveStudentLogin(S), { studentId: 'st1', email: 'ethan@example.test' }, 'POST', '/academics/students/st1/account?schoolId=s1', { email: 'ethan@example.test' }),
]

const enrollment = [
  read('useEnrollmentList', () => kinds.useEnrollmentList(S, Y, { status: 'pending' }), `${school}/years/y1/enrollments`, { status: 'pending' }),
  read('useEnrollmentSummary', () => kinds.useEnrollmentSummary(S, Y, { since: '2027-01-11' }), `${school}/years/y1/enrollments/summary`, { since: '2027-01-11' }),
  read('useMovements', () => kinds.useMovements(S, week), `${school}/movements`, week),
  read('useStudentEnrollments', () => kinds.useStudentEnrollments(S, 'st1'), '/academics/students/st1/enrollment', { schoolId: S }),
  write('useAdmitStudent', () => kinds.useAdmitStudent(S, Y), { gradeLevel: '7' }, 'POST', `${school}/years/y1/admissions`, { gradeLevel: '7' }),
  write('useWithdrawStudent', () => kinds.useWithdrawStudent(S, Y), { studentId: 'st1', reason: 'moved' }, 'POST', `${school}/years/y1/students/st1/withdraw`, { reason: 'moved' }),
  write('useTransferStudent', () => kinds.useTransferStudent(S, Y), { studentId: 'st1', toSchoolId: 's2' }, 'POST', `${school}/years/y1/students/st1/transfer`, { toSchoolId: 's2' }),
  write('useReEnrollStudent', () => kinds.useReEnrollStudent(S, Y), { studentId: 'st1', gradeLevel: '8' }, 'POST', `${school}/years/y1/students/st1/re-enroll`, { gradeLevel: '8' }),
  write('useMarkNoShow', () => kinds.useMarkNoShow(S, Y), { studentId: 'st1' }, 'POST', `${school}/years/y1/students/st1/no-show`, {}),
]

const contact = [
  read('useContactList', () => kinds.useContactList(S, { missingPhone: true }), `${school}/contacts`, { missingPhone: true }),
  read('useContactRecord', () => kinds.useContactRecord(S, 'c1'), `${school}/contacts/c1`),
  read('useFamilyList', () => kinds.useFamilyList(S, { namePrefix: 'Ha' }), `${school}/families`, { namePrefix: 'Ha', includeMembers: true }),
  read('useFamilyRecord', () => kinds.useFamilyRecord(S, 'f1'), `${school}/families/f1`),
  read('useFamilyMembers', () => kinds.useFamilyMembers(S, 'f1'), `${school}/families/f1/members`),
  write('useLinkContact', () => kinds.useLinkContact(S), { studentId: 'st1' }, 'POST', `${school}/contacts`, { studentId: 'st1' }),
  write('useSaveContact', () => kinds.useSaveContact(S), { contactId: 'c1', firstName: 'Sarah' }, 'PATCH', `${school}/contacts/c1`, { firstName: 'Sarah' }),
  write('useSaveFamily', () => kinds.useSaveFamily(S), { familyId: 'f1', familyName: 'Hayes' }, 'PATCH', `${school}/families/f1`, { familyName: 'Hayes' }),
]

const staff = [
  read('useStaffList', () => kinds.useStaffList(S, { search: 'ro' }), '/staff', { schoolId: S, search: 'ro' }),
  read('useStaffActivity', () => kinds.useStaffActivity(['u2', 'u1', 'u2']), '/users/summary', { view: 'presence', userIds: 'u1,u2' }),
  read('useStaffSummary', () => kinds.useStaffSummary(S), '/staff/summary', { schoolId: S }),
  read('useStaffRecord', () => kinds.useStaffRecord('t1'), '/staff/t1'),
  read('useOwnAccount', () => kinds.useOwnAccount('u1'), '/users/u1'),
  read('useStaffAssignments', () => kinds.useStaffAssignments('t1'), '/staff/t1/assignments'),
  read('useStaffAttendance', () => kinds.useStaffAttendance(S, week), `/schools/${S}/staff-attendance`, week),
  write('useAddStaff', () => kinds.useAddStaff(), { firstName: 'Maya' }, 'POST', '/staff', { firstName: 'Maya' }),
  write('useAddStaffWithLogin', () => kinds.useAddStaffWithLogin(), { firstName: 'Maya' }, 'POST', '/staff/with-user', { firstName: 'Maya' }),
  write('useSaveStaff', () => kinds.useSaveStaff(), { staffId: 't1', title: 'Counselor' }, 'PATCH', '/staff/t1', { title: 'Counselor' }),
  write('useGiveStaffLogin', () => kinds.useGiveStaffLogin(), { staffId: 't1', role: 'Teacher' }, 'POST', '/staff/t1/account', { role: 'Teacher' }),
  write('useSaveStaffAttendance', () => kinds.useSaveStaffAttendance(S), { date: DAY, entries: [] }, 'PUT', `/schools/${S}/staff-attendance/${DAY}`, { entries: [] }),
]

const section = [
  read('useSectionList', () => kinds.useSectionList(S, { status: 'open' }), '/academics/sections', { schoolId: S, status: 'open' }),
  read('useSectionsSummary', () => kinds.useSectionsSummary(S, { mine: true, date: DAY }), '/academics/sections/summary', { schoolId: S, teacher: 'me', date: DAY }),
  read('useSectionRecord', () => kinds.useSectionRecord(S, 'x1'), '/academics/sections/x1', { schoolId: S }),
  read('useSectionRoster', () => kinds.useSectionRoster(S, 'x1', { date: DAY }), '/academics/sections/x1/students', { schoolId: S, date: DAY }),
  read('useLessons', () => kinds.useLessons(S, 'x1'), '/academics/sections/x1/lessons', { schoolId: S }),
  read('useLessonsOn', () => kinds.useLessonsOn(S, 'x1', DAY), '/academics/sections/x1/lessons', { schoolId: S }),
  read('useDiary', () => kinds.useDiary(S, 'x1', week), '/academics/sections/x1/diary', { schoolId: S, ...week }),
  write('useCreateSection', () => kinds.useCreateSection(), { courseId: 'k1' }, 'POST', '/academics/sections', { courseId: 'k1' }),
  write('useSaveSection', () => kinds.useSaveSection(S), { sectionId: 'x1', room: '12' }, 'PATCH', '/academics/sections/x1?schoolId=s1', { room: '12' }),
  write('useCloseSection', () => kinds.useCloseSection(S), { sectionId: 'x1', reason: 'merged' }, 'POST', '/academics/sections/x1/close?schoolId=s1', { reason: 'merged' }),
  write('useReopenSection', () => kinds.useReopenSection(S), { sectionId: 'x1' }, 'POST', '/academics/sections/x1/reopen?schoolId=s1', {}),
  write('useAddStudentsToSection', () => kinds.useAddStudentsToSection(S), { sectionId: 'x1', studentIds: ['st1'] }, 'POST', '/academics/sections/x1/students/batch?schoolId=s1', { studentIds: ['st1'] }),
  write('useMoveStudentToSection', () => kinds.useMoveStudentToSection(S), { sectionId: 'x1', studentId: 'st1', toSectionId: 'x2' }, 'POST', '/academics/sections/x1/students/st1/move?schoolId=s1', { toSectionId: 'x2' }),
  write('useAddLesson', () => kinds.useAddLesson(S), { sectionId: 'x1', title: 'Ratios' }, 'POST', '/academics/sections/x1/lessons?schoolId=s1', { title: 'Ratios' }),
  write('useSaveLesson', () => kinds.useSaveLesson(S), { sectionId: 'x1', lessonId: 'l1', version: 1 }, 'PATCH', '/academics/sections/x1/lessons/l1?schoolId=s1', { version: 1 }),
  write('useSaveDiary', () => kinds.useSaveDiary(S), { sectionId: 'x1', date: DAY, note: 'Bring a ruler' }, 'PUT', `/academics/sections/x1/diary/${DAY}?schoolId=s1`, { note: 'Bring a ruler' }),
  read('useCoverOffers', () => kinds.useCoverOffers(S, { date: DAY }), '/academics/cover-offers', { schoolId: S, date: DAY }),
  read('useCoverFree', () => kinds.useCoverFree(S, 'x1', 'p3'), '/academics/cover-offers', { schoolId: S, view: 'free', sectionId: 'x1', classPeriodId: 'p3' }),
  write('useOfferCover', () => kinds.useOfferCover(S), { sectionId: 'x1', classPeriodId: 'p3', staffIds: ['t1'] }, 'POST', '/academics/cover-offers', { schoolId: S, sectionId: 'x1', classPeriodId: 'p3', staffIds: ['t1'] }),
  write('useAnswerCoverOffer', () => kinds.useAnswerCoverOffer(S), { offerId: 'o1', action: 'accept' }, 'PATCH', '/academics/cover-offers/o1?schoolId=s1', { action: 'accept' }),
]

const course = [
  read('useCourseList', () => kinds.useCourseList(S, { gradeLevel: '7' }), '/academics/courses', { schoolId: S, gradeLevel: '7' }),
  read('useCourseRecord', () => kinds.useCourseRecord(S, 'k1'), '/academics/courses/k1', { schoolId: S }),
  read('useCourseUsage', () => kinds.useCourseUsage(S, Y), '/academics/courses/usage', { schoolId: S, academicYearId: Y }),
  read('useCourseOfferings', () => kinds.useCourseOfferings(S, { courseId: 'k1' }), '/academics/course-offerings', { schoolId: S, courseId: 'k1' }),
  write('useCreateCourse', () => kinds.useCreateCourse(), { courseName: 'Algebra' }, 'POST', '/academics/courses', { courseName: 'Algebra' }),
  write('useSaveCourse', () => kinds.useSaveCourse(S), { courseId: 'k1', courseName: 'Algebra 1' }, 'PATCH', '/academics/courses/k1?schoolId=s1', { courseName: 'Algebra 1' }),
  write('useRetireCourse', () => kinds.useRetireCourse(S), { courseId: 'k1' }, 'DELETE', '/academics/courses/k1?schoolId=s1'),
]

const exam = [
  read('useExamList', () => kinds.useExamList(S, { academicYearId: Y }), '/academics/exams', { schoolId: S, academicYearId: Y }),
  read('useExamRecord', () => kinds.useExamRecord(S, 'e1'), '/academics/exams/e1', { schoolId: S }),
  read('useExamProgress', () => kinds.useExamProgress(S, 'e1'), '/academics/exams/e1', { schoolId: S, view: 'summary' }),
  read('useExamPapers', () => kinds.useExamPapers(S, 'e1'), '/academics/exams/e1/courses', { schoolId: S }),
  write('useCreateExam', () => kinds.useCreateExam(), { examName: 'Midterm' }, 'POST', '/academics/exams', { examName: 'Midterm' }),
  write('useSaveExam', () => kinds.useSaveExam(S), { examId: 'e1', examName: 'Midterm exam' }, 'PATCH', '/academics/exams/e1?schoolId=s1', { examName: 'Midterm exam' }),
  write('useMoveExam', () => kinds.useMoveExam(S), { examId: 'e1', targetStatus: 'published' }, 'PATCH', '/academics/exams/e1/status?schoolId=s1', { targetStatus: 'published' }),
  read('useScores', () => kinds.useScores(S, 'e1', { examCourseId: 'p1' }), '/academics/exams/e1/scores', { schoolId: S, examCourseId: 'p1' }),
  write('useSaveScores', () => kinds.useSaveScores(S, 'e1'), { scores: [] }, 'POST', '/academics/exams/e1/scores/bulk?schoolId=s1', { scores: [] }),
  write('useCorrectScore', () => kinds.useCorrectScore(S, 'e1'), { scoreId: 'm1', marksObtained: 41 }, 'PATCH', '/academics/exams/e1/scores/m1?schoolId=s1', { marksObtained: 41 }),
  read('useExamScoreSheets', () => kinds.useExamScoreSheets(S, 'e1', { examCourseId: 'p1' }), '/academics/exams/e1/score-sheets', { schoolId: S, examCourseId: 'p1' }),
  write('useMoveScoreSheet', () => kinds.useMoveScoreSheet(S, 'e1'), { action: 'return', examCourseId: 'p1', sectionId: 'x1', part: 'whole', expectedVersion: 2, note: 'Check row 4' }, 'POST', '/academics/exams/e1/score-sheets/return?schoolId=s1', { examCourseId: 'p1', sectionId: 'x1', part: 'whole', expectedVersion: 2, note: 'Check row 4' }),
  read('useScoreChanges', () => kinds.useScoreChanges(S, 'e1', { status: 'pending' }), '/academics/exams/e1/score-change-requests', { schoolId: S, status: 'pending' }),
  write('useRequestScoreChange', () => kinds.useRequestScoreChange(S, 'e1'), { examCourseId: 'p1', enrollmentId: 'n1', rawScore: 41, reason: 'Added wrong' }, 'POST', '/academics/exams/e1/score-change-requests?schoolId=s1', { examCourseId: 'p1', enrollmentId: 'n1', rawScore: 41, reason: 'Added wrong' }),
  write('useDecideScoreChange', () => kinds.useDecideScoreChange(S, 'e1'), { requestId: 'q1', decision: 'approve', expectedVersion: 1 }, 'POST', '/academics/exams/e1/score-change-requests/q1/approve?schoolId=s1', { expectedVersion: 1 }),
  read('useScoreHistory', () => kinds.useScoreHistory(S, 'e1', 'm1'), '/academics/exams/e1/scores/m1/history', { schoolId: S }),
]

const attendance = [
  read('useSectionDay', () => kinds.useSectionDay(S, 'x1', DAY), '/academics/section-attendance', { schoolId: S, sectionId: 'x1', date: DAY }),
  read('useSectionDays', () => kinds.useSectionDays(S, 'x1', week), '/academics/section-attendance', { schoolId: S, sectionId: 'x1', ...week }),
  read('useStudentDays', () => kinds.useStudentDays(S, 'x1', 'st1', week), '/academics/section-attendance/student/st1', { schoolId: S, sectionId: 'x1', startDate: week.from, endDate: week.to }),
  read('useSchoolDay', () => kinds.useSchoolDay(S, Y, DAY), '/academics/attendance/overview', { schoolId: S, academicYearId: Y, date: DAY }),
  read('useSchoolAbsences', () => kinds.useSchoolAbsences(S, DAY), '/academics/attendance', { schoolId: S, date: DAY, status: 'absent,excused', include: 'guardianContact', limit: 200 }),
  read('useSchoolOutAndLate', () => kinds.useSchoolOutAndLate(S, DAY), '/academics/attendance', { schoolId: S, date: DAY, status: 'absent,excused,late,tardy', limit: 200 }),
  read('useAttendanceDue', () => kinds.useAttendanceDue(S, { mine: true }), '/academics/attendance/summary', { schoolId: S, view: 'backlog', teacher: 'me' }),
  read('useAttendanceFollowUps', () => kinds.useAttendanceFollowUps(S, { days: 3 }), '/academics/attendance/follow-ups', { schoolId: S, days: 3 }),
  read('useTakesAttendance', () => kinds.useTakesAttendance(S), '/schools/s1/configuration'),
  write('useCorrectAttendance', () => kinds.useCorrectAttendance(S), { date: DAY, sectionId: 'x1', studentId: 'st1', status: 'excused' }, 'PATCH', `/academics/section-attendance/${DAY}/x1/st1?schoolId=s1`, { status: 'excused' }),
  write('useClearAttendance', () => kinds.useClearAttendance(S), { date: DAY, sectionId: 'x1', studentId: 'st1', expectedVersion: 2 }, 'DELETE', `/academics/section-attendance/${DAY}/x1/st1?schoolId=s1`, { expectedVersion: 2 }),
]

const leave = [
  read('useLeaveForToday', () => kinds.useLeaveForToday(S, DAY), '/schools/s1/leave', { from: DAY, to: '2027-05-11' }),
  read('useStaffLeave', () => kinds.useStaffLeave(S, { ...week, status: 'pending' }), `/schools/${S}/leave`, { ...week, status: 'pending' }),
  read('useLeaveInvolvingMe', () => kinds.useLeaveInvolvingMe(S, week), `/schools/${S}/leave`, { ...week, involving: 'me' }),
  read('useStaffMemberLeave', () => kinds.useStaffMemberLeave('t1'), '/staff/t1/leave', { limit: 100 }),
  read('useStaffLeaveRequest', () => kinds.useStaffLeaveRequest('t1', 'v1'), '/staff/t1/leave/v1'),
  write('useRecordStaffLeave', () => kinds.useRecordStaffLeave(), { staffId: 't1', startDate: DAY }, 'POST', '/staff/t1/leave', { startDate: DAY }),
  write('useApproveStaffLeave', () => kinds.useApproveStaffLeave(), { staffId: 't1', leaveId: 'v1' }, 'PATCH', '/staff/t1/leave/v1/approve', {}),
  write('useDeclineStaffLeave', () => kinds.useDeclineStaffLeave(), { staffId: 't1', leaveId: 'v1', rejectionReason: 'Exam week' }, 'PATCH', '/staff/t1/leave/v1/reject', { rejectionReason: 'Exam week' }),
  write('useCancelStaffLeave', () => kinds.useCancelStaffLeave(), { staffId: 't1', leaveId: 'v1' }, 'PATCH', '/staff/t1/leave/v1/cancel', {}),
  read('useStudentLeaveQueue', () => kinds.useStudentLeaveQueue(S), '/academics/leave-requests', { schoolId: S }),
  read('useStudentLeaveToday', () => kinds.useStudentLeaveToday(S, DAY), '/academics/leave-requests', { schoolId: S, from: DAY, to: DAY }),
  read('useStudentLeave', () => kinds.useStudentLeave(S, 'st1'), '/academics/students/st1/leave-requests', { schoolId: S }),
  write('useAskStudentLeave', () => kinds.useAskStudentLeave(S, 'st1'), { startDate: DAY }, 'POST', '/academics/students/st1/leave-requests?schoolId=s1', { startDate: DAY }),
  write('useDecideStudentLeave', () => kinds.useDecideStudentLeave(S), { studentId: 'st1', leaveId: 'v1', status: 'approved', version: 1 }, 'PATCH', '/academics/students/st1/leave-requests/v1?schoolId=s1', { status: 'approved', version: 1 }),
]

const room = [
  read('useResidences', () => kinds.useResidences(S), `${school}/residences`),
  read('useResidenceRooms', () => kinds.useResidenceRooms(S, 'h1'), `${school}/residences/h1/occupancy`),
  read('useResidencies', () => kinds.useResidencies(S), `${school}/residencies`, {}),
  write('useCreateResidence', () => kinds.useCreateResidence(S), { name: 'Birch' }, 'POST', `${school}/residences`, { name: 'Birch' }),
  write('useUpdateResidence', () => kinds.useUpdateResidence(S, 'h1'), { name: 'Birch' }, 'PATCH', `${school}/residences/h1`, { name: 'Birch' }),
  write('useSaveRoom', () => kinds.useSaveRoom(S, 'h1'), { roomId: 'r1', capacity: 4 }, 'PUT', `${school}/residences/h1/rooms/r1`, { capacity: 4 }),
  write('useGiveBed', () => kinds.useGiveBed(S), { studentId: 'st1' }, 'POST', `${school}/residencies`, { studentId: 'st1' }),
  write('useMoveBed', () => kinds.useMoveBed(S), { residencyId: 'n1', roomId: 'r2' }, 'POST', `${school}/residencies/n1/move`, { roomId: 'r2' }),
  write('useEndStay', () => kinds.useEndStay(S), { residencyId: 'n1', endDate: DAY }, 'POST', `${school}/residencies/n1/end`, { endDate: DAY }),
  read('usePasses', () => kinds.usePasses(S, { overdue: true }), `${school}/residential-leaves`, { overdue: true }),
  write('useAskForPass', () => kinds.useAskForPass(S), { studentId: 'st1', reason: 'Home' }, 'POST', `${school}/residential-leaves`, { studentId: 'st1', reason: 'Home' }),
  write('useDecidePass', () => kinds.useDecidePass(S), { leaveId: 'l1', decision: 'approve' }, 'POST', `${school}/residential-leaves/l1/decide`, { decision: 'approve' }),
  write('useMarkPassOut', () => kinds.useMarkPassOut(S), { leaveId: 'l1' }, 'POST', `${school}/residential-leaves/l1/out`, {}),
  write('useMarkPassReturned', () => kinds.useMarkPassReturned(S), { leaveId: 'l1', note: 'With family' }, 'POST', `${school}/residential-leaves/l1/return`, { note: 'With family' }),
  write('useCancelPass', () => kinds.useCancelPass(S), { leaveId: 'l1' }, 'POST', `${school}/residential-leaves/l1/cancel`, {}),
  read('useNightAttendance', () => kinds.useNightAttendance(S, 'h1', night), `${school}/residences/h1/roll-calls/${DAY}/night`),
  write('useSaveNightAttendance', () => kinds.useSaveNightAttendance(S, 'h1', night), { entries: [] }, 'PUT', `${school}/residences/h1/roll-calls/${DAY}/night`, { entries: [] }),
  read('useNightAttendanceAlerts', () => kinds.useNightAttendanceAlerts(S, night), `${school}/residential-roll-call-alerts`, night),
]

const T = '/academics/transport'
const transport = [
  read('useBuses', () => kinds.useBuses(S), `${T}/vehicles`, { schoolId: S }),
  read('useBus', () => kinds.useBus(S, 'b1'), `${T}/vehicles`, { schoolId: S }),
  write('useCreateBus', () => kinds.useCreateBus(S), { name: 'Bus 2' }, 'POST', `${T}/vehicles`, { schoolId: S, name: 'Bus 2' }),
  write('useUpdateBus', () => kinds.useUpdateBus(S, 'b1'), { isActive: false }, 'PATCH', `${T}/vehicles/b1?schoolId=s1`, { isActive: false }),
  read('useRoutes', () => kinds.useRoutes(S), `${T}/routes`, { schoolId: S }),
  read('useRoute', () => kinds.useRoute(S, 'o1'), `${T}/routes/o1`, { schoolId: S }),
  read('useRouteRiders', () => kinds.useRouteRiders(S, 'o1'), `${T}/routes/o1/riders`, { schoolId: S }),
  write('useCreateRoute', () => kinds.useCreateRoute(S), { name: 'North' }, 'POST', `${T}/routes`, { schoolId: S, name: 'North' }),
  write('useUpdateRoute', () => kinds.useUpdateRoute(S, 'o1'), { name: 'North' }, 'PATCH', `${T}/routes/o1?schoolId=s1`, { name: 'North' }),
  read('useStudentRoute', () => kinds.useStudentRoute(S, 'st1'), `${T}/assignments/st1`, { schoolId: S }),
  read('useRouteRiders', () => kinds.useRouteRiders(S, 'o1', { direction: 'to_school', date: DAY }), `${T}/routes/o1/riders`, { schoolId: S, direction: 'to_school', date: DAY }),
  write('usePutOnRoute', () => kinds.usePutOnRoute(S), { studentId: 'st1', routeId: 'o1' }, 'PUT', `${T}/assignments/st1`, { schoolId: S, routeId: 'o1' }),
  write('useTakeOffRoute', () => kinds.useTakeOffRoute(S), 'st1', 'DELETE', `${T}/assignments/st1?schoolId=s1`),
  read('useLiveTrips', () => kinds.useLiveTrips(S), `${T}/live`, { schoolId: S }),
  write('useStartTrip', () => kinds.useStartTrip(S, 'o1'), { direction: 'pickup' }, 'POST', `${T}/routes/o1/trips`, { schoolId: S, direction: 'pickup' }),
  write('useEndTrip', () => kinds.useEndTrip(S, 'o1'), 'w1', 'DELETE', `${T}/routes/o1/trips/w1?schoolId=s1`),
  write('useBoardStudents', () => kinds.useBoardStudents(S, 'o1', 'w1'), [], 'POST', `${T}/routes/o1/trips/w1/scans`, { schoolId: S, scans: [] }),
  read('useStudentBus', () => kinds.useStudentBus(S, 'st1'), `${T}/students/st1/bus`, { schoolId: S }),
]

const L = '/academics/library'
const loan = [
  read('useBooks', () => kinds.useBooks(S, ' owl '), `${L}/titles`, { schoolId: S, q: 'owl' }),
  read('useBook', () => kinds.useBook(S, 'i1'), `${L}/titles/i1`, { schoolId: S }),
  read('useBookCopy', () => kinds.useBookCopy(S, 'BC 1'), `${L}/copies/BC%201`, { schoolId: S }),
  read('useBorrowerLoans', () => kinds.useBorrowerLoans(S, 'st1'), `${L}/loans`, { schoolId: S, borrowerId: 'st1' }),
  read('useOverdueLoans', () => kinds.useOverdueLoans(S), `${L}/loans/overdue`, { schoolId: S }),
  write('useLendBook', () => kinds.useLendBook(S), { barcode: 'BC1' }, 'POST', `${L}/loans`, { schoolId: S, barcode: 'BC1' }),
  write('useReturnBook', () => kinds.useReturnBook(S), { barcode: 'BC1' }, 'POST', `${L}/returns`, { schoolId: S, barcode: 'BC1' }),
]

const P = '/academics/ptm'
const meeting = [
  read('useMeetingDays', () => kinds.useMeetingDays(S, DAY), P, { schoolId: S, from: DAY }),
  read('useMeetingTimes', () => kinds.useMeetingTimes(S, 'm1'), `${P}/m1/slots`, { schoolId: S }),
  read('useMeetingTimes', () => kinds.useMeetingTimes(S, 'm1', { teacherUserId: 'u1' }), `${P}/m1/slots`, { schoolId: S, teacherUserId: 'u1' }),
  write('useBookMeetingTime', () => kinds.useBookMeetingTime(S, 'm1'), { slotId: 'u1~1300', studentId: 'st1' }, 'POST', `${P}/m1/slots/u1~1300/book?schoolId=${S}`, { studentId: 'st1' }),
  write('useCancelMeetingTime', () => kinds.useCancelMeetingTime(S, 'm1'), 'u1~1300', 'POST', `${P}/m1/slots/u1~1300/cancel?schoolId=${S}`),
]

const G = `/academics/schools/${S}`
const people = [
  read('usePeopleTags', () => kinds.usePeopleTags(S), `${G}/tags`),
  read('usePeopleGroups', () => kinds.usePeopleGroups(S), `${G}/groups`),
  read('usePeopleGroupMembers', () => kinds.usePeopleGroupMembers(S, 'g1'), `${G}/groups/g1/members`),
]

const N = '/academics/notices'
const F = '/academics/forms'
const notice = [
  read('useNotices', () => kinds.useNotices(S), N, { schoolId: S, view: 'mine' }),
  read('useNotice', () => kinds.useNotice(S, 'n1'), `${N}/n1`, { schoolId: S }),
  read('useNoticeReceipts', () => kinds.useNoticeReceipts(S, 'n1'), `${N}/n1/receipts`, { schoolId: S }),
  write('useCreateNotice', () => kinds.useCreateNotice(S), { title: 'Snow day' }, 'POST', `${N}?schoolId=s1`, { title: 'Snow day' }),
  write('useUpdateNotice', () => kinds.useUpdateNotice(S, 'n1'), { title: 'Snow day' }, 'PATCH', `${N}/n1?schoolId=s1`, { title: 'Snow day' }),
  write('useSaveNotice', () => kinds.useSaveNotice(S), { noticeId: 'n1', title: 'Snow day' }, 'PATCH', `${N}/n1?schoolId=s1`, { title: 'Snow day' }),
  write('useAcknowledgeNotice', () => kinds.useAcknowledgeNotice(S), 'n1', 'POST', `${N}/n1/acknowledge?schoolId=s1`),
  read('useForms', () => kinds.useForms(S), F, { schoolId: S }),
  read('useForm', () => kinds.useForm(S, 'g1'), `${F}/g1`, { schoolId: S }),
  read('useFormAnswers', () => kinds.useFormAnswers(S, 'g1'), `${F}/g1/responses`, { schoolId: S, state: 'answered' }),
  read('useFormUnanswered', () => kinds.useFormUnanswered(S, 'g1'), `${F}/g1/responses`, { schoolId: S, state: 'missing' }),
  read('useFormResponse', () => kinds.useFormResponse(S, 'g1', 'st1'), `${F}/g1/responses/st1`, { schoolId: S }),
  write('useCreateForm', () => kinds.useCreateForm(S), { title: 'Trip' }, 'POST', `${F}?schoolId=s1`, { title: 'Trip' }),
  write('useUpdateForm', () => kinds.useUpdateForm(S, 'g1'), { title: 'Trip' }, 'PATCH', `${F}/g1?schoolId=s1`, { title: 'Trip' }),
  write('useSendForm', () => kinds.useSendForm(S, 'g1', 'st1'), { answers: {} }, 'PUT', `${F}/g1/responses/st1?schoolId=s1`, { answers: {} }),
]

const M = '/messages/conversations'
const A = '/messages/guardians/absence'
const message = [
  read('useConversations', () => kinds.useConversations(S), M, { schoolId: S }),
  read('useSupervisedConversations', () => kinds.useSupervisedConversations(S), `${M}/supervised`, { schoolId: S }),
  read('useConversationMessages', () => kinds.useConversationMessages(S, 'v1', { before: 40 }), `${M}/v1/messages`, { schoolId: S, before: 40 }),
  write('useStartConversation', () => kinds.useStartConversation(S), { text: 'Hi' }, 'POST', M, { schoolId: S, text: 'Hi' }),
  write('useSendMessage', () => kinds.useSendMessage(S, 'v1'), { text: 'Hi' }, 'POST', `${M}/v1/messages`, { schoolId: S, text: 'Hi' }),
  write('useMarkConversationRead', () => kinds.useMarkConversationRead(S, 'v1'), 41, 'POST', `${M}/v1/read`, { schoolId: S, seq: 41 }),
  read('useSchoolMessages', () => kinds.useSchoolMessages(S), '/messages/system/inbox', { schoolId: S }),
  read('useStaffInbox', () => kinds.useStaffInbox(S), '/messages/inbox', { schoolId: S }),
  read('useMessagePrefs', () => kinds.useMessagePrefs(S), '/messages/preferences', { schoolId: S }),
  write('useSaveMessagePrefs', () => kinds.useSaveMessagePrefs(S), { push: true, mutedCategories: [] }, 'PUT', '/messages/preferences', { push: true, mutedCategories: [], schoolId: S }),
  read('usePushKey', () => kinds.usePushKey(), '/messages/push/key'),
  write('useMarkSchoolMessageRead', () => kinds.useMarkSchoolMessageRead(S), { sendId: 'm1', deliveredAt: `${DAY}T16:00:00Z` }, 'POST', '/messages/system/read', { schoolId: S, sendId: 'm1', deliveredAt: `${DAY}T16:00:00Z` }),
  read('useAbsenceNoteQueue', () => kinds.useAbsenceNoteQueue(S), '/messages/whatsapp/queue', { schoolId: S }),
  read('useMessageFile', () => kinds.useMessageFile(S, 'v1', 'a1'), `${M}/v1/attachments/a1`, { schoolId: S }),
  read('useAbsenceNoteTemplate', () => kinds.useAbsenceNoteTemplate(S), `${A}/template`, { schoolId: S }),
  read('useAbsenceNotes', () => kinds.useAbsenceNotes(S, 'q1'), `${A}/q1`, { schoolId: S }),
  write('useSaveAbsenceNoteTemplate', () => kinds.useSaveAbsenceNoteTemplate(S), { language: 'en-US', body: 'Absent' }, 'PUT', `${A}/template?schoolId=s1`, { language: 'en-US', body: 'Absent' }),
  write('useCheckAbsenceNotes', () => kinds.useCheckAbsenceNotes(S), { date: DAY, studentIds: ['st1'] }, 'POST', A, { schoolId: S, date: DAY, studentIds: ['st1'], dryRun: true, whatsapp: true }),
  write('useQueueAbsenceNotes', () => kinds.useQueueAbsenceNotes(S), { date: DAY, studentIds: ['st1'], requestId: 'r1' }, 'POST', A, { schoolId: S, date: DAY, studentIds: ['st1'], requestId: 'r1', whatsapp: true }),
  write('useMarkAbsenceNote', () => kinds.useMarkAbsenceNote(S), { status: 'opened' }, 'POST', '/messages/whatsapp/queue/mark', { schoolId: S, status: 'opened' }),
]

const Q = '/academics/inquiries'
const inquiry = [
  read('useInquiries', () => kinds.useInquiries(S, { stage: 'inquiry', source: 'phone' }), Q, { schoolId: S, stage: 'inquiry', source: 'phone' }),
  read('useInquirySummary', () => kinds.useInquirySummary(S), `${Q}/summary`, { schoolId: S }),
  read('useInquiry', () => kinds.useInquiry(S, 'q1'), `${Q}/q1`, { schoolId: S }),
  read('useInquiryActivities', () => kinds.useInquiryActivities(S, 'q1'), `${Q}/q1/activities`, { schoolId: S }),
  write('useCreateInquiry', () => kinds.useCreateInquiry(S), { studentName: 'Ada' }, 'POST', Q, { schoolId: S, studentName: 'Ada' }),
  write('useUpdateInquiry', () => kinds.useUpdateInquiry(S, 'q1'), { stage: 'visited' }, 'PATCH', `${Q}/q1?schoolId=s1`, { stage: 'visited' }),
  write('useAddInquiryActivity', () => kinds.useAddInquiryActivity(S, 'q1'), { note: 'Called' }, 'POST', `${Q}/q1/activities?schoolId=s1`, { note: 'Called' }),
  write('useAdmitInquiry', () => kinds.useAdmitInquiry(S, 'q1'), { fromLead: true }, 'POST', `${Q}/q1/admit?schoolId=s1`, { fromLead: true }),
]

const D = '/academics/school-documents'
const document = [
  read('useSchoolDocuments', () => kinds.useSchoolDocuments(S), D, { schoolId: S }),
  read('useOwnPapers', () => kinds.useOwnPapers(S, 'u1'), '/users/u1'),
  read('useSchoolDocuments', () => kinds.useSchoolDocuments(S, { staffId: 't1' }), '/academics/staff/t1/documents', { schoolId: S }),
  read('useExpiringDocuments', () => kinds.useExpiringDocuments(S, 60), `${D}/expiring`, { schoolId: S, withinDays: 60 }),
  write('useRemoveSchoolDocument', () => kinds.useRemoveSchoolDocument(S), 'd1', 'DELETE', `${D}/d1?schoolId=s1`),
]

const approval = [
  read('useApprovalsInbox', () => kinds.useApprovalsInbox(S), '/academics/approvals/inbox', { schoolId: S }),
  write('useRemindAttendance', () => kinds.useRemindAttendance(S), { date: DAY, sectionIds: ['x1'] }, 'POST', '/academics/approvals/nudges?schoolId=s1', { date: DAY, sectionIds: ['x1'], reason: 'attendance_not_taken' }),
  write('useRemindScoresDue', () => kinds.useRemindScoresDue(S), { examId: 'e1', academicYearId: Y, sectionIds: ['x1'] }, 'POST', '/academics/approvals/nudges?schoolId=s1', { examId: 'e1', academicYearId: Y, sectionIds: ['x1'], reason: 'marks_not_entered' }),
]

const day = { schoolId: S, view: 'timetable', date: DAY }
const timetable = [
  read('useTimetable', () => kinds.useTimetable(S, { mine: true }, DAY), '/academics/sections', { ...day, teacher: 'me' }),
  read('useTimetable', () => kinds.useTimetable(S, { studentId: 'st1' }, DAY), '/academics/sections', { ...day, studentId: 'st1' }),
  read('useSchoolTimetable', () => kinds.useSchoolTimetable(S, DAY, { coverNeeded: true }), '/academics/sections', { ...day, scope: 'school', cover: 'needed', limit: 500 }),
  read('useTimetableRange', () => kinds.useTimetableRange(S, 'classes', week), '/academics/sections', { schoolId: S, view: 'timetable', ...week, scope: 'classes' }),
  read('useSetupAttention', () => kinds.useSetupAttention(S), '/academics/sections', { schoolId: S, view: 'attention' }),
]

const X = '/academics/sections/x1'
const post = { kind: 'classwork', postId: 'w1' } as const
/** Built on the backend and not deployed: each of these is off until the server's next release. */
const EV = `/schools/s1/calendar-dates/${DAY}/events`
const NEXT_RELEASE: Row[] = [
  read('useNoticeReaders', () => kinds.useNoticeReaders(S, 'n1'), `${N}/n1/readers`, { schoolId: S }),
  read('useMessageFile', () => kinds.useMessageFile(S, null, 'a1'), `${M}/draft-attachments/a1`, { schoolId: S }),
  read('useMessageThumbnail', () => kinds.useMessageThumbnail(S, 'v1', 'a1'), `${M}/v1/attachments/a1/thumbnail`, { schoolId: S }),
  write('useRemindNotice', () => kinds.useRemindNotice(S), 'n1', 'POST', `${N}/n1/remind?schoolId=s1`),
  write('useAssignConversation', () => kinds.useAssignConversation(S), { conversationId: 'v1', staffId: 't1', version: 2 }, 'POST', `${M}/v1/assign`, { schoolId: S, staffId: 't1', version: 2 }),
  write('useCloseConversation', () => kinds.useCloseConversation(S), { conversationId: 'v1', version: 3 }, 'POST', `${M}/v1/close`, { schoolId: S, version: 3 }),
  write('useMuteConversation', () => kinds.useMuteConversation(S), { conversationId: 'v1', muted: true }, 'POST', `${M}/v1/mute`, { schoolId: S, muted: true }),
  write('useLeaveConversation', () => kinds.useLeaveConversation(S), 'v1', 'POST', `${M}/v1/leave`, { schoolId: S }),
  read('useRecipients', () => kinds.useRecipients(S, { q: ' may ' }), `${M}/recipients`, { schoolId: S, q: 'may' }),
  write('useRemindForm', () => kinds.useRemindForm(S), 'g1', 'POST', `${F}/g1/remind?schoolId=s1`),
  read('useAbsenceAutoNotice', () => kinds.useAbsenceAutoNotice(S), '/messages/absence-notices/settings', { schoolId: S }),
  write('useSaveAbsenceAutoNotice', () => kinds.useSaveAbsenceAutoNotice(S), { enabled: true, sendAt: '10:15' }, 'PUT', '/messages/absence-notices/settings?schoolId=s1', { enabled: true, sendAt: '10:15' }),
  read('useHostelFeePreview', () => kinds.useHostelFeePreview(S, 'st1', { academicYear: '2026-27', billingPeriod: '2027-02' }), `${school}/residential/students/st1/hostel-fee-preview`, { academicYear: '2026-27', billingPeriod: '2027-02' }),
  read('useMyTrips', () => kinds.useMyTrips(S), '/academics/transport/my-trips', { schoolId: S }),
  read('useClassTeachers', () => kinds.useClassTeachers(S, { staffId: 't1' }), '/academics/sections/class-teachers', { schoolId: S, staffId: 't1' }),
  read('useLessonPlan', () => kinds.useLessonPlan(S, 'x1'), `${X}/lessons/plan`, { schoolId: S }),
  read('useLessonCoverage', () => kinds.useLessonCoverage(S, Y), '/academics/lesson-coverage', { schoolId: S, academicYearId: Y }),
  read('useClassPosts', () => kinds.useClassPosts(S, 'x1'), `${X}/stream`, { schoolId: S }),
  read('usePostComments', () => kinds.usePostComments(S, 'x1', post), `${X}/stream/classwork/w1/comments`, { schoolId: S }),
  read('useSchoolDocuments', () => kinds.useSchoolDocuments(S, { vehicleId: 'b1' }), '/academics/transport/vehicles/b1/documents', { schoolId: S }),
  write('useReorderLessons', () => kinds.useReorderLessons(S, 'x1'), { version: 0, lessonIds: ['l1'] }, 'PUT', `${X}/lessons/order?schoolId=s1`, { version: 0, lessonIds: ['l1'] }),
  write('useAddComment', () => kinds.useAddComment(S, 'x1', post), 'Done', 'POST', `${X}/stream/classwork/w1/comments?schoolId=s1`, { text: 'Done' }),
  write('useDeleteComment', () => kinds.useDeleteComment(S, 'x1', post), 'c1', 'DELETE', `${X}/stream/classwork/w1/comments/c1?schoolId=s1`),
  write('useHideComment', () => kinds.useHideComment(S, 'x1', post), { commentId: 'c1', hidden: true }, 'PUT', `${X}/stream/classwork/w1/comments/c1/visibility?schoolId=s1`, { hidden: true }),
  write('useCoverOfferAction', () => kinds.useCoverOfferAction(S), { offerId: 'o1', action: 'accept', expectedVersion: 1 }, 'PATCH', '/academics/cover-offers/o1?schoolId=s1', { action: 'accept', expectedVersion: 1 }),
  write('useCopyOfferings', () => kinds.useCopyOfferings(S), { fromSessionId: 'a', toSessionId: 'b', gradeLevel: '7', dryRun: true }, 'POST', '/academics/course-offerings/copy', { schoolId: S, fromSessionId: 'a', toSessionId: 'b', gradeLevel: '7', dryRun: true }),
  read('useDayEvents', () => kinds.useDayEvents(S, DAY), EV),
  read('useRangeEvents', () => kinds.useRangeEvents(S, DAY, DAY), '/schools/s1/calendar-events', { from: DAY, to: DAY }),
  write('useSaveDayEventDetail', () => kinds.useSaveDayEventDetail(S, DAY), { eventKey: 'exam.0a1b2c3d4e.0', location: 'Gym', expectedHeadcount: 40 }, 'PUT', `${EV}/exam.0a1b2c3d4e.0/detail`, { location: 'Gym', expectedHeadcount: 40 }),
  write('useMarkDayEventSeen', () => kinds.useMarkDayEventSeen(S, DAY), 'exam.0a1b2c3d4e.0', 'POST', `${EV}/exam.0a1b2c3d4e.0/seen`),
  write('useDismissDuplicate', () => kinds.useDismissDuplicate(S), ['st1', 'st2'], 'POST', '/academics/students/duplicate-candidates/dismiss', { schoolId: S, studentIds: ['st1', 'st2'] }),
]

const calendar = [
  write('useAddCalendarEvent', () => kinds.useAddCalendarEvent(S), { kind: 'club', title: 'Robotics', date: DAY, isAllDay: true, audience: 'whole_school' }, 'POST', '/schools/s1/calendar-events', { kind: 'club', title: 'Robotics', date: DAY, isAllDay: true, audience: 'whole_school' }),
  write('useRemoveCalendarEvent', () => kinds.useRemoveCalendarEvent(S), { date: DAY, eventKey: 'other.0a1b2c3d4e.0' }, 'DELETE', `/schools/s1/calendar-dates/${DAY}/events/other.0a1b2c3d4e.0`),
]

const ROWS: Row[] = [calendar, timetable, approval, student, enrollment, contact, staff, section, course, exam, attendance, leave, room, transport, loan, meeting, notice, message, inquiry, document, ...people, healthRoom].flat()

const switches = (on: boolean) => Object.fromEntries(FEATURE_KEYS.map((key) => [key, on]))
function mount<T>(use: () => T, on: Record<string, boolean> = switches(true)) {
  const client = new QueryClient()
  client.setQueryData(featureSwitchesKey(), on)
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return { client, ...renderHook(use, { wrapper }) }
}

beforeEach(() => {
  calls.length = 0
})

describe('every hook asks for exactly one thing', () => {
  it.each([...ROWS, ...NEXT_RELEASE].map((row) => [row.hook, row.call[0], row.call[1], row] as const))('%s: %s %s', async (_hook, _method, _url, { use, input, call: [method, url, sent] }) => {
    const { result } = mount(use)
    if (input !== undefined) await act(() => (result.current as Loose).mutateAsync(input as never))
    await waitFor(() => expect(calls).toHaveLength(1))
    const [call] = calls
    expect([call?.method, call?.url]).toEqual([method, url])
    expect(call && 'body' in call ? call.body : call?.params).toEqual(sent)
  })

  it('covers every hook the kinds export', () => {
    const tested = new Set([...ROWS, ...NEXT_RELEASE].map((row) => row.hook))
    // Their several steps have their own tests below.
    tested.add('useAddSchoolDocument').add('useUploadMessageFile').add('useMessageFileLink')
    // Reads several notices at once: its own test below.
    tested.add('useNoticesNotRead').add('useBusAideGaps')
    tested.add('useOwnProctorDuties').add('useScoreSheets').add('useTextConsents').add('useStaffLeaveWaiting')
    expect(Object.keys(kinds).filter((name) => /^use(?!Kind)/.test(name) && !tested.has(name))).toEqual([])
  })
})

/** Not deployed (edforge #2393), or deployed and left out of the server's own list until edforge PR 2484. */
const NOT_LISTED = new Set(['/academics/attendance/follow-ups', A, `${A}/template`, `${A}/q1`])

const spec = process.env.EDFORGE_API_SPEC
describe('against the deployed API', () => {
  it.skipIf(!spec)('has every method and path', () => {
    const { paths } = JSON.parse(readFileSync(spec ?? '', 'utf8')) as { paths: Record<string, object> }
    const routes = Object.entries(paths).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => ({ method: method.toUpperCase(), path: new RegExp(`^${path.replace(/\{[^}]+\}/g, '[^/]+')}$`) })),
    )
    const unknown = ROWS.map(({ call: [method, url] }) => [method, url.split('?')[0] ?? ''] as const).filter(([method, url]) => !NOT_LISTED.has(url) && !routes.some((r) => r.method === method && r.path.test(url)))
    expect(unknown).toEqual([])
  })
})

describe('the waiting leave the frame counts', () => {
  const today = '2027-02-10'
  const reply = (...status: string[]) => ({ items: status.map((s) => ({ status: s })) })

  it('reads the staff summary under the key Today shares, and reads it again after a decision', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    const before = get.mock.calls.length
    get.mockResolvedValueOnce({ leaveWaiting: 3 })
    const { client, result } = mount(() => kinds.useStaffLeaveWaiting(S, today))
    await waitFor(() => expect(result.current).toBe(3))
    expect(client.getQueryData(['staff', 'summary', S])).toEqual({ leaveWaiting: 3 })
    expect(get.mock.calls.length).toBe(before + 1)
    get.mockResolvedValueOnce({ leaveWaiting: 2 })
    await act(() => client.invalidateQueries({ queryKey: ['staff'] }))
    await waitFor(() => expect(result.current).toBe(2))
    expect(get.mock.calls.at(-1)?.slice(0, 2)).toEqual(['/staff/summary', { schoolId: S }])
  })

  it('counts what waits in a list a page has read where the summary has no count', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    get.mockResolvedValueOnce({ total: 48 })
    const { client, result } = mount(() => kinds.useStaffLeaveWaiting(S, today))
    await waitFor(() => expect(client.getQueryData(['staff', 'summary', S])).toEqual({ total: 48 }))
    expect(result.current).toBeUndefined()
    get.mockResolvedValueOnce(reply('pending', 'pending'))
    const key = kinds.leaveKeys.school(S, kinds.waitingLeaveRange(today))
    await act(() => client.fetchQuery({ queryKey: key, queryFn: () => index.apiGet('/the-page-read') }))
    await waitFor(() => expect(result.current).toBe(2))
  })

  it('keeps no figure from a summary that has since failed', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    get.mockResolvedValueOnce({ leaveWaiting: 3 })
    const { client, result } = mount(() => kinds.useStaffLeaveWaiting(S, today))
    await waitFor(() => expect(result.current).toBe(3))
    get.mockRejectedValueOnce(Object.assign(new Error('no'), { status: 403 }))
    await act(() => client.invalidateQueries({ queryKey: ['staff'] }))
    await waitFor(() => expect(result.current).toBeUndefined())
  })

  it('asks nothing of someone who may not read it', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    const before = get.mock.calls.length
    const { result } = mount(() => kinds.useStaffLeaveWaiting(S, today, { canRead: false }))
    expect(result.current).toBeUndefined()
    expect(get.mock.calls.length).toBe(before)
  })
})

describe('what comes with the next release', () => {
  afterEach(() => {
    refuse = undefined
  })

  it.each(NEXT_RELEASE.filter((row) => row.call[0] === 'GET').map((row) => [row.hook, row] as const))('%s is off while the server has no such route', async (_hook, { use }) => {
    refuse = () => 404
    const { result } = mount(use as () => { state: string })
    await waitFor(() => expect(result.current.state).toBe('off'))
  })

  it("a bus's papers wait for the bus, and never show the school's own", () => {
    expect(mount(() => kinds.useSchoolDocuments(S, { vehicleId: undefined })).result.current.state).toBe('loading')
    expect(mount(() => kinds.useSchoolDocuments(S, { staffId: undefined })).result.current.state).toBe('loading')
    expect(calls).toHaveLength(0)
  })

  it("a staff member not known yet shows nothing, even once the school's own papers are read", async () => {
    const { result } = mount(() => ({ school: kinds.useSchoolDocuments(S), staff: kinds.useSchoolDocuments(S, { staffId: undefined }) }))
    await waitFor(() => expect(result.current.school.state).toBe('ready'))
    expect(result.current.staff.data).toBeUndefined()
  })

  it('a hostel fee the server could not work out is a failure, never a figure', async () => {
    refuse = () => 422
    const { result } = mount(() => kinds.useHostelFeePreview(S, 'st1', { academicYear: '2026-27', billingPeriod: '2027-02' }))
    await waitFor(() => expect(result.current).toMatchObject({ state: 'failed', data: undefined }))
  })

  it('riders of one way are off for a school that does not keep ways and days, while all its riders still show', async () => {
    const index = await import('../index')
    const riders = vi.spyOn(index, 'apiGet').mockImplementation(async (_url, params) => {
      if (params && 'direction' in params) throw Object.assign(new Error('off'), { isAxiosError: true, response: { status: 409, data: { code: 'TRANSPORT_RIDER_DAYS_DISABLED' } } })
      return { items: [] }
    })
    const { result } = mount(() => [kinds.useRouteRiders(S, 'o1', { direction: 'to_school' }), kinds.useRouteRiders(S, 'o1')])
    await waitFor(() => expect(result.current.map((r) => r.state)).toEqual(['off', 'ready']))
    riders.mockRestore()
  })

  it("a staff member not known yet shows nothing, even once the school's own papers are read", async () => {
    const { result } = mount(() => ({ school: kinds.useSchoolDocuments(S), staff: kinds.useSchoolDocuments(S, { staffId: undefined }) }))
    await waitFor(() => expect(result.current.school.state).toBe('ready'))
    expect(result.current.staff.data).toBeUndefined()
  })

  it('reads the next page of posts from where the last one ended', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet').mockResolvedValueOnce({ items: [{ postId: 'w1' }], nextCursor: 'c2' }).mockResolvedValueOnce({ items: [{ postId: 'w2' }] })
    const { result } = mount(() => kinds.useClassPosts(S, 'x1', { role: 'Parent' }))
    await waitFor(() => expect(result.current.hasMore).toBe(true))
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current).toMatchObject({ rows: [{ postId: 'w1' }, { postId: 'w2' }], hasMore: false }))
    expect(get.mock.calls.at(-1)).toMatchObject([`${X}/stream`, { schoolId: S, cursor: 'c2' }, { meta: { roleContext: 'Parent' } }])
  })

  it("says which staff could not be checked, apart from those who have not seen the event", async () => {
    const index = await import('../index')
    const event = { eventKey: 'e1', seenByMe: true, unseenCount: 1, unseenStaffIds: ['t1'], unknownCount: 2, unknownStaffIds: ['t2', 't3'] }
    vi.spyOn(index, 'apiGet').mockResolvedValueOnce({ schoolId: S, date: DAY, items: [event] })
    const { result } = mount(() => kinds.useDayEvents(S, DAY))
    await waitFor(() => expect(result.current.state).toBe('ready'))
    const [read] = result.current.data?.items ?? []
    expect([read?.unseenCount, read?.unseenStaffIds, read?.unknownCount, read?.unknownStaffIds]).toEqual([1, ['t1'], 2, ['t2', 't3']])
  })

  it('counts the parents who haven’t read each notice only while acadNoticeReaders is on (#2479)', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    const before = get.mock.calls.length
    const ids = ['n1']
    const off = mount(() => kinds.useNoticesNotRead(S, ids), { ...switches(true), acadNoticeReaders: false })
    expect(off.result.current.size).toBe(0)
    expect(get.mock.calls.length).toBe(before)
    get.mockResolvedValueOnce({ noticeId: 'n1', audience: 'families', audienceCount: 32, readCount: 29, notReadCount: 3 })
    const { result } = mount(() => kinds.useNoticesNotRead(S, ids))
    await waitFor(() => expect(result.current.get('n1')).toBe(3))
    expect(get.mock.calls.at(-1)?.slice(0, 2)).toEqual(['/academics/notices/n1/readers', { schoolId: S }])
  })

  it('reads the score sheets of each exam asked for, and nothing for none (#2380)', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    const before = get.mock.calls.length
    const none: string[] = []
    expect(mount(() => kinds.useScoreSheets(S, none)).result.current).toEqual([])
    expect(get.mock.calls.length).toBe(before)
    get.mockResolvedValueOnce({ examId: 'e1', items: [] })
    const ids = ['e1']
    const { result } = mount(() => kinds.useScoreSheets(S, ids))
    await waitFor(() => expect(result.current).toEqual([{ examId: 'e1', items: [] }]))
    expect(get.mock.calls.at(-1)?.slice(0, 2)).toEqual(['/academics/exams/e1/score-sheets', { schoolId: S }])
  })

  it('reads the teacher’s own exam duties by day only while acadProctorDuties is on (#2534)', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    const before = get.mock.calls.length
    const days = ['2027-02-12']
    const off = mount(() => kinds.useOwnProctorDuties(S, days), { ...switches(true), acadProctorDuties: false })
    expect(off.result.current.size).toBe(0)
    expect(get.mock.calls.length).toBe(before)
    const duty = { sittingId: 's1', examId: 'x', date: '2027-02-12', startTime: '10:00', endTime: '12:30', room: 'Room 208', gradeLevel: '10', subject: 'English', role: 'proctor' }
    get.mockResolvedValueOnce({ items: [duty] })
    const { result } = mount(() => kinds.useOwnProctorDuties(S, days))
    await waitFor(() => expect(result.current.get('2027-02-12')).toEqual([duty]))
    expect(get.mock.calls.at(-1)?.slice(0, 2)).toEqual(['/academics/exam-duties/mine', { schoolId: S, date: '2027-02-12' }])
  })

  it('reads the buses with no aide only with the switch on', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet')
    const before = get.mock.calls.length
    const off = mount(() => kinds.useBusAideGaps(S, '2027-02-10'), { ...switches(true), acadBusAideGaps: false })
    expect(off.result.current).toEqual([])
    expect(get.mock.calls.length).toBe(before)
    get.mockResolvedValueOnce({ items: [{ routeId: 'r3', busLabel: 'Bus 3' }] })
    const { result } = mount(() => kinds.useBusAideGaps(S, '2027-02-10'))
    await waitFor(() => expect(result.current).toEqual([{ routeId: 'r3', busLabel: 'Bus 3' }]))
    expect(get.mock.calls.at(-1)?.slice(0, 2)).toEqual(['/academics/transport/aide-gaps', { schoolId: S, date: '2027-02-10' }])
  })

  it('says when some of the people to write to could not be read, on any page', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet').mockResolvedValueOnce({ items: [{ name: 'Maya' }], cursor: 'c2' }).mockResolvedValueOnce({ items: [{ name: 'May' }], partial: true })
    const { result } = mount(() => kinds.useRecipients(S, { q: 'ma' }))
    await waitFor(() => expect(result.current).toMatchObject({ partial: false, hasMore: true }))
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current).toMatchObject({ rows: [{ name: 'Maya' }, { name: 'May' }], partial: true, hasMore: false }))
    expect(get.mock.calls.at(-1)?.[1]).toEqual({ schoolId: S, q: 'ma', cursor: 'c2' })
  })

  it('reads the next page of classes and how far each is through its lessons', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet').mockResolvedValueOnce({ sections: [{ sectionId: 'x1' }], nextCursor: 'c2' }).mockResolvedValueOnce({ sections: [{ sectionId: 'x2' }] })
    const { result } = mount(() => kinds.useLessonCoverage(S, Y))
    await waitFor(() => expect(result.current.hasMore).toBe(true))
    act(() => result.current.loadMore())
    await waitFor(() => expect(result.current).toMatchObject({ rows: [{ sectionId: 'x1' }, { sectionId: 'x2' }], hasMore: false }))
    expect(get.mock.calls.at(-1)?.slice(0, 2)).toEqual(['/academics/lesson-coverage', { schoolId: S, academicYearId: Y, cursor: 'c2' }])
  })
})

describe('what a hook will not ask', () => {
  it('nothing without the right to read, and nothing the school has switched off', () => {
    expect(mount(() => kinds.useStudentList(S, {}, { canRead: false })).result.current.state).toBe('refused')
    expect(mount(() => kinds.useResidences(S), switches(false)).result.current.state).toBe('off')
    expect(calls).toHaveLength(0)
  })

  it.each(['acadTransport', 'acadBusTracking'])('no live bus while %s is off', (key) => {
    const on = { ...switches(true), [key]: false }
    expect(mount(() => kinds.useLiveTrips(S), on).result.current.state).toBe('off')
    expect(mount(() => kinds.useStudentBus(S, 'st1'), on).result.current.state).toBe('off')
    expect(calls).toHaveLength(0)
  })

  it('about more than 200 people at once: the rest go in a second request, and all are answered', async () => {
    const index = await import('../index')
    const asked: string[][] = []
    const get = vi.spyOn(index, 'apiGet').mockImplementation(async (_url, params) => {
      const ids = String(params?.userIds).split(',')
      asked.push(ids)
      return { items: ids.map((userId) => ({ userId })) }
    })
    const people = Array.from({ length: 201 }, (_, i) => `u${i}`)
    const { result } = mount(() => kinds.useStaffActivity(people))
    await waitFor(() => expect(result.current.state).toBe('ready'))
    get.mockRestore()
    expect(asked.map((ids) => ids.length)).toEqual([200, 1])
    expect(result.current.data?.items.map((person) => person.userId).sort()).toEqual([...people].sort())
  })

  it('nothing until it knows which school, record or paper', () => {
    expect(mount(() => kinds.useStudentList(undefined)).result.current.state).toBe('loading')
    expect(mount(() => kinds.useScores(S, 'e1', {})).result.current.state).toBe('loading')
    expect(calls).toHaveLength(0)
  })

  it('acts in the role it is told', async () => {
    mount(() => kinds.useStudentRecord(S, 'st1', { role: 'Parent' }))
    await waitFor(() => expect(calls[0]?.role).toBe('Parent'))
  })
})

describe('a school that does not take attendance here', () => {
  it.each([
    [{ features: { attendance: false } }, false],
    [{ features: {} }, true],
    [{}, true],
  ])('%o reads as %s', async (configuration, takes) => {
    const index = await import('../index')
    vi.spyOn(index, 'apiGet').mockResolvedValueOnce(configuration)
    const { result } = mount(() => kinds.useTakesAttendance(S))
    await waitFor(() => expect(result.current).toMatchObject({ state: 'ready', data: takes }))
  })
})

type Role = 'Staff' | 'Parent' | 'Student'
const familyReads: [string, (role: Role) => unknown][] = [
  ['the student list', (role) => kinds.useStudentList(S, {}, { role })],
  ['a record', (role) => kinds.useStudentRecord(S, 'st1', { role })],
  ['a profile', (role) => kinds.useStudentProfile(S, 'st1', { role })],
  ['a family', (role) => kinds.useStudentFamilyView(S, 'st1', { role })],
  ['classes', (role) => kinds.useStudentClasses(S, 'st1', Y, { role })],
  ['an attendance summary', (role) => kinds.useStudentAttendanceSummary(S, 'st1', Y, { role })],
  ['days in a class', (role) => kinds.useStudentDays(S, 'x1', 'st1', week, { role })],
  ['enrollments', (role) => kinds.useStudentEnrollments(S, 'st1', { role })],
  ['leave', (role) => kinds.useStudentLeave(S, 'st1', { role })],
  ['loans', (role) => kinds.useBorrowerLoans(S, 'st1', { role })],
  ['meeting days', (role) => kinds.useMeetingDays(S, DAY, { role })],
  ['meeting times', (role) => kinds.useMeetingTimes(S, 'm1', { role })],
  ['the bus', (role) => kinds.useStudentBus(S, 'st1', { role })],
  ['form answers', (role) => kinds.useFormResponse(S, 'f1', 'st1', { role })],
  ['a form', (role) => kinds.useForm(S, 'f1', { role })],
  ['the forms', (role) => kinds.useForms(S, { role })],
  ['a notice', (role) => kinds.useNotice(S, 'n1', { role })],
  ['the notices', (role) => kinds.useNotices(S, { role })],
  ['the exams', (role) => kinds.useExamList(S, {}, { role })],
  ['an exam', (role) => kinds.useExamRecord(S, 'e1', { role })],
  ['exam papers', (role) => kinds.useExamPapers(S, 'e1', { role })],
  ['the classes', (role) => kinds.useSectionList(S, {}, { role })],
  ['a class', (role) => kinds.useSectionRecord(S, 'x1', { role })],
  ['a class roster', (role) => kinds.useSectionRoster(S, 'x1', { role })],
  ['lessons', (role) => kinds.useLessons(S, 'x1', { role })],
  ['a lesson plan', (role) => kinds.useLessonPlan(S, 'x1', { role })],
  ['class posts', (role) => kinds.useClassPosts(S, 'x1', { role })],
  ['comments', (role) => kinds.usePostComments(S, 'x1', post, { role })],
  ['conversations', (role) => kinds.useConversations(S, { role })],
  ['messages', (role) => kinds.useConversationMessages(S, 'v1', { role })],
  ['a file on a message', (role) => kinds.useMessageFile(S, 'v1', 'a1', { role })],
  ['who to write to', (role) => kinds.useRecipients(S, { role })],
  ['messages from the school', (role) => kinds.useSchoolMessages(S, { role })],
  ['a diary', (role) => kinds.useDiary(S, 'x1', week, { role })],
]

describe('someone who is staff and a parent', () => {
  it.each(familyReads)('%s: a staff answer is never reused for the family page', async (_what, use) => {
    const { result } = mount(() => [use('Staff'), use('Parent')])
    await waitFor(() => expect((result.current as { state: string }[]).map((r) => r.state)).toEqual(['ready', 'ready']))
    expect(calls.map((c) => c.role)).toEqual(['Staff', 'Parent'])
  })

  it('writes as the parent on the family pages', async () => {
    const { result } = mount(() => [
      kinds.useStartConversation(S, 'Parent'),
      kinds.useSendMessage(S, 'v1', 'Parent'),
      kinds.useMarkConversationRead(S, 'v1', 'Parent'),
      kinds.useMuteConversation(S, 'Parent'),
      kinds.useMarkSchoolMessageRead(S, 'Parent'),
    ])
    for (const write of result.current as Loose[]) await act(() => write.mutateAsync({} as never))
    expect(calls.map((c) => c.role)).toEqual(Array(5).fill('Parent'))
  })
})

describe('a student and another student\'s records', () => {
  afterEach(() => {
    days = []
    refuse = undefined
  })

  it('shows only their own days in that class, whatever the server sends', async () => {
    const own = { studentId: 'st1', sectionId: 'x1', date: DAY }
    days = [own, { ...own, studentId: 'st2' }, { ...own, sectionId: 'x2' }]
    const { result } = mount(() => kinds.useStudentDays(S, 'x1', 'st1', week, { role: 'Student' }))
    await waitFor(() => expect(result.current.data).toEqual([own]))
    expect(calls[0]?.role).toBe('Student')
  })

  it('is refused another student\'s record and attendance, and gets nothing to show', async () => {
    refuse = (url) => (url.includes('/st2') ? 403 : undefined)
    const { result } = mount(() => [
      kinds.useStudentRecord(S, 'st2', { role: 'Student' }),
      kinds.useStudentProfile(S, 'st2', { role: 'Student' }),
      kinds.useStudentAttendanceSummary(S, 'st2', Y, { role: 'Student' }),
      kinds.useStudentDays(S, 'x1', 'st2', week, { role: 'Student' }),
    ])
    await waitFor(() => expect(result.current.map((r) => r.state)).toEqual(Array(4).fill('refused')))
    expect(result.current.every((r) => r.data === undefined)).toBe(true)
    expect(new Set(calls.map((c) => c.role))).toEqual(new Set(['Student']))
  })
})

describe('night attendance someone else saved first', () => {
  it('reads the sheet again and hands the page the reason', async () => {
    const index = await import('../index')
    const changed = Object.assign(new Error('changed'), { response: { status: 409, data: { code: 'ROLL_CALL_CHANGED', message: 'changed' } } })
    const put = vi.spyOn(index, 'apiPut').mockRejectedValueOnce(changed)
    const { result } = mount(() => ({ sheet: kinds.useNightAttendance(S, 'h1', night), save: kinds.useSaveNightAttendance(S, 'h1', night) }))
    await waitFor(() => expect(result.current.sheet.state).toBe('ready'))
    await act(() => result.current.save.mutateAsync({ version: 1, entries: [] } as never).catch(() => undefined))
    await waitFor(() => expect(calls.filter((c) => c.method === 'GET')).toHaveLength(2))
    expect(result.current.save.error).toBe(changed)
    put.mockRestore()
  })
})

describe('a staff member\'s own papers', () => {
  const account = async (body: object) => {
    const index = await import('../index')
    return vi.spyOn(index, 'apiGet').mockImplementation(async (url, params) => {
      calls.push({ method: 'GET', url, params })
      return url === '/users/u1' ? body : { items: [{ documentType: 'licence' }] }
    })
  }

  it('finds their staff id first, and never reads the school\'s papers', async () => {
    const spy = await account({ userId: 'u1', staffId: 't1' })
    const { result } = mount(() => kinds.useOwnPapers(S, 'u1'))
    await waitFor(() => expect(result.current).toMatchObject({ state: 'ready', data: { items: [{ documentType: 'licence' }] } }))
    expect(calls.map((c) => c.url)).toEqual(['/users/u1', '/academics/staff/t1/documents'])
    spy.mockRestore()
  })
  it('is missing for someone who is not staff', async () => {
    const spy = await account({ userId: 'u1' })
    const { result } = mount(() => kinds.useOwnPapers(S, 'u1'))
    await waitFor(() => expect(result.current.state).toBe('missing'))
    expect(calls.map((c) => c.url)).toEqual(['/users/u1'])
    spy.mockRestore()
  })
})

describe('meeting times', () => {
  it('wait for a teacher named and not known yet, and never show everyone\'s in their place', async () => {
    const { result } = mount(() => ({ all: kinds.useMeetingTimes(S, 'm1'), own: kinds.useMeetingTimes(S, 'm1', { teacherUserId: undefined }) }))
    await waitFor(() => expect(result.current.all.state).toBe('ready'))
    expect(result.current.own.data).toBeUndefined()
    expect(calls).toHaveLength(1)
  })
  it('count a student once, and only the students asked about', () => {
    const time = (bookedStudentId?: string) => ({ slotId: 'x', ptmId: 'm1', teacherUserId: 'u1', startTime: '13:00', endTime: '13:10', booked: !!bookedStudentId, bookedStudentId, version: 1 })
    expect(kinds.studentsBooked([time('st1'), time('st1'), time('elsewhere'), time()], ['st1', 'st2'])).toBe(1)
  })
})

describe('a class\'s lessons on one day', () => {
  it('counts a lesson on the day it was taught, or planned for until then', async () => {
    const index = await import('../index')
    const lesson = (lessonId: string, plannedOn?: string, coveredOn?: string) => ({ lessonId, plannedOn, coveredOn })
    const items = [lesson('planned', DAY), lesson('taught late', '2026-12-01', DAY), lesson('taught early', DAY, '2026-12-01'), lesson('another day', '2026-12-01'), lesson('no day')]
    const spy = vi.spyOn(index, 'apiGet').mockResolvedValue({ items })
    const { result } = mount(() => kinds.useLessonsOn(S, 'x1', DAY))
    await waitFor(() => expect(result.current.data?.map((l) => l.lessonId)).toEqual(['planned', 'taught late']))
    spy.mockRestore()
  })
})

describe('the school timetable', () => {
  const page = (sectionId: string, rest: object = {}) => ({ date: DAY, schoolId: S, isSchoolDay: true, bell: null, periods: [{ sectionId }], ...rest })
  const pages = async (...answers: object[]) => {
    const index = await import('../index')
    return vi.spyOn(index, 'apiGet').mockImplementation(async (url, params) => {
      calls.push({ method: 'GET', url, params })
      return answers[calls.length - 1]
    })
  }

  it('reads every page before it answers, and keeps a failed leave read', async () => {
    const spy = await pages(page('x1', { nextCursor: 'c1' }), page('x2', { nextCursor: 'c2', coverUnavailable: true }), page('x3'))
    const { result } = mount(() => kinds.useSchoolTimetable(S, DAY))
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(calls.map((c) => (c.params as { cursor?: string }).cursor)).toEqual([undefined, 'c1', 'c2'])
    expect(result.current.data).toMatchObject({ periods: [{ sectionId: 'x1' }, { sectionId: 'x2' }, { sectionId: 'x3' }], coverUnavailable: true, nextCursor: undefined })
    spy.mockRestore()
  })
})

it('past passes wait for a student, as the server asks', () => {
  expect(mount(() => kinds.usePasses(S, { status: 'all' })).result.current.state).toBe('loading')
  expect(calls).toHaveLength(0)
})

it('a page and its count share one request, and a save refreshes both', async () => {
  const { result } = mount(() => ({ day: kinds.useSchoolDay(S, Y, DAY), count: useAttendanceToday(S, Y, DAY), save: kinds.useCorrectAttendance(S) }))
  await waitFor(() => expect(result.current.day.state).toBe('ready'))
  expect(calls.map((c) => c.method)).toEqual(['GET'])
  await act(() => result.current.save.mutateAsync({ date: DAY, sectionId: 'x1', studentId: 'st1', status: 'excused' } as never))
  await waitFor(() => expect(calls.map((c) => c.method)).toEqual(['GET', 'PATCH', 'GET']))
})

describe('adding a school document', () => {
  afterEach(() => vi.unstubAllGlobals())
  const file = new File(['x'], 'permit.pdf', { type: 'application/pdf' })

  async function add(stored: () => Promise<unknown>) {
    const index = await import('../index')
    vi.spyOn(index, 'apiPost').mockImplementation(async (url) => {
      calls.push({ method: 'POST', url })
      return { document: { documentId: 'd1' }, uploadUrl: 'https://storage.test/put' }
    })
    vi.stubGlobal('fetch', vi.fn(stored))
    const { result } = mount(() => kinds.useAddSchoolDocument(S))
    let error: unknown
    await act(() => result.current.mutateAsync({ file, details: { documentType: 'permit' } as never }).catch((e: unknown) => (error = e)))
    return error
  }

  it('announces it, stores the file, then confirms it', async () => {
    expect(await add(async () => ({ ok: true }))).toBeUndefined()
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([`POST ${D}?schoolId=s1`, `POST ${D}/d1/complete?schoolId=s1`])
  })

  it('takes the record back when the file does not get through', async () => {
    const error = await add(async () => ({ ok: false, status: 403 }))
    expect(error).toBeInstanceOf(kinds.DocumentUploadError)
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: `${D}/d1?schoolId=s1` })
  })
})

describe('sending a file with a message', () => {
  afterEach(() => vi.unstubAllGlobals())
  const file = new File(['x'], 'trip.pdf', { type: 'application/pdf' })
  const announced = { schoolId: S, fileName: 'trip.pdf', fileType: 'application/pdf', fileSize: 1 }

  it.each([
    ['v1', `${M}/v1/attachments`],
    [null, `${M}/draft-attachments`],
  ])('in conversation %s: announces it, stores it, and gives its id', async (conversationId, url) => {
    const index = await import('../index')
    vi.spyOn(index, 'apiPost').mockResolvedValueOnce({ attachmentId: 'a1', uploadUrl: 'https://files.test/a1' })
    const put = vi.fn(async () => ({ ok: true }))
    vi.stubGlobal('fetch', put)
    const { result } = mount(() => kinds.useUploadMessageFile(S, conversationId))
    await act(async () => expect(await result.current.mutateAsync(file)).toBe('a1'))
    expect(index.apiPost).toHaveBeenLastCalledWith(url, announced, expect.anything())
    expect(put).toHaveBeenCalledWith('https://files.test/a1', expect.objectContaining({ method: 'PUT', body: file }))
  })

  it('asks for a file’s link each time, so a pressed file never opens an old one', async () => {
    const index = await import('../index')
    const get = vi.spyOn(index, 'apiGet').mockResolvedValue({ downloadUrl: 'https://files.test/a1' })
    const { result } = mount(() => kinds.useMessageFileLink(S, 'v1'))
    await act(async () => void (await result.current.mutateAsync('a1')))
    await act(async () => void (await result.current.mutateAsync('a1')))
    expect(get).toHaveBeenCalledTimes(2)
    expect(get).toHaveBeenLastCalledWith(`${M}/v1/attachments/a1`, { schoolId: S }, expect.anything())
  })

  it('gives no id when the file does not get through', async () => {
    const index = await import('../index')
    vi.spyOn(index, 'apiPost').mockResolvedValueOnce({ attachmentId: 'a1', uploadUrl: 'https://files.test/a1' })
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403 })))
    const { result } = mount(() => kinds.useUploadMessageFile(S, 'v1'))
    await act(() => expect(result.current.mutateAsync(file)).rejects.toBeInstanceOf(kinds.DocumentUploadError))
  })
})
