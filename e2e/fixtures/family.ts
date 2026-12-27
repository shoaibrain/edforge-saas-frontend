/**
 * One made-up student's school day, for the parent and student specs: the
 * record the sign-in is linked to, one class today, one assignment, the term's
 * attendance and grades, and one bill that is past due. The clock stands at
 * 10:15 on a Wednesday morning in the mocked school's time zone.
 */
import type { Page, Route } from '@playwright/test'
import { invoice } from './finance'
import { E2E_TENANT } from './role-data.mjs'

export const FAMILY_DAY = '2027-02-10'
/** 10:15 in Asia/Kathmandu (UTC+5:45). */
const NOW = `${FAMILY_DAY}T04:30:00Z`

export async function mockFamilyDay(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date(NOW))

  const get = (url: string | RegExp, body: unknown) =>
    page.route(url, (route: Route) => (route.request().method() === 'GET' ? route.fulfill({ json: body }) : route.fallback()))

  await get(/\/api\/academics\/students(\?|$)/, {
    items: [{ studentId: 'stu-aarav', firstName: 'Aarav', lastName: 'Sharma', schoolId: E2E_TENANT.schoolId, currentGradeLevel: '9', gradeLevel: '9', status: 'active' }],
  })
  await get(/\/api\/academics\/students\/stu-aarav\/sections/, [
    { sectionId: 'sec-9a', sectionName: 'Class 9 A', courseId: 'course-math', courseName: 'Mathematics', teacherName: 'Sita Karki', meetings: [] },
  ])
  await get(/\/api\/academics\/students\/stu-aarav\/attendance(\?|$)/, {
    items: [{ id: 'att-1', studentId: 'stu-aarav', date: FAMILY_DAY, status: 'present', createdAt: NOW, updatedAt: NOW }],
  })
  await get(/\/api\/academics\/students\/stu-aarav\/attendance\/summary/, {
    totalDays: 100,
    present: 94,
    absent: 6,
    late: 0,
    excused: 0,
    halfDay: 0,
    attendanceRate: 94,
  })
  await get(/\/api\/academics\/result-cards(\?|$)/, { items: [] })
  await get(/\/api\/academics\/students\/stu-aarav\/grades/, { studentId: 'stu-aarav', gpa: { cumulativeGpa: 3.6 }, grades: [] })
  await get(/\/api\/academics\/sections\?.*view=timetable/, {
    items: [
      { date: FAMILY_DAY, order: 1, classPeriodId: 'p2', periodName: 'Period 2', startTime: '11:00', endTime: '11:45', sectionId: 'sec-9a', sectionName: 'Class 9 A', courseName: 'Mathematics', room: 'Room 8' },
    ],
    nonSchoolDates: [],
  })
  await get(/\/api\/academics\/classwork\?/, {
    items: [{ itemId: 'work-1', sectionId: 'sec-9a', title: 'Algebra worksheet', type: 'assignment', status: 'published', dueDate: '2027-02-11', createdAt: NOW }],
  })
  await get(/\/api\/finance\/schools\/[^/]+\/invoices\?/, {
    items: [invoice({ id: 'inv-term', invoiceNumber: 'INV-2083-0007', billingPeriod: 'Magh', status: 'overdue', issuedDate: '2027-01-15', dueDate: '2027-01-30' })],
    hasMore: false,
  })
}
