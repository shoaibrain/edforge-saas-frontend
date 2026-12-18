/**
 * Family Today on the review school (shell/today/today.html, persona parent):
 * Sarita Sharma's two children, Aarav (Grade 6) and Anu (Grade 3), on
 * Wednesday 1 Poush 2083. Aarav is at school since 9:42 AM, has two pieces of
 * homework due Thursday and owes NPR 4,500 for Mangsir, 12 days late; Anu is
 * at school since 9:38 AM and paid up. The calendar has the second term exams
 * from Friday and the Grade 6 parent meeting on 9 Poush.
 */
import { http, HttpResponse, type RequestHandler } from 'msw'

const API = '/api'
const SCHOOL = 'school-e2e'

const kid = (studentId: string, firstName: string, gradeLevel: string) => ({
  studentId,
  firstName,
  lastName: 'Sharma',
  email: '',
  gradeLevel,
  enrollmentStatus: 'enrolled',
  schoolId: SCHOOL,
})
const KIDS = [kid('stu-aarav', 'Aarav', '6'), kid('stu-anu', 'Anu', '3')]
const ARRIVED: Record<string, string> = { 'stu-aarav': '2026-12-16T03:57:00.000Z', 'stu-anu': '2026-12-16T03:53:00.000Z' }

const homework = (id: string, title: string) => ({
  itemId: id,
  sectionId: 'sec-aarav-sci',
  schoolId: SCHOOL,
  type: 'assignment',
  title,
  status: 'published',
  dueDate: '2026-12-17T10:00:00.000Z',
  createdAt: '2026-12-10T00:00:00.000Z',
  updatedAt: '2026-12-10T00:00:00.000Z',
})

const invoice = {
  id: 'inv-aarav-mangsir',
  invoiceNumber: 'INV-2083-0412',
  studentAccountId: 'acct-aarav',
  studentId: 'stu-aarav',
  studentName: 'Aarav Sharma',
  schoolId: SCHOOL,
  schoolName: 'Scoggins Middle School',
  academicYear: '2083',
  billingPeriod: 'Mangsir fees',
  lineItems: [],
  grandTotal: 4500,
  amountPaid: 0,
  amountDue: 4500,
  currency: 'NPR',
  dueDate: '2026-12-04',
  status: 'overdue',
}

const block = (blockId: string, blockName: string, startDate: string, endDate: string, blockDescriptor: string) => ({
  blockId,
  blockName,
  blockDescriptor,
  startDate,
  endDate,
  schoolId: SCHOOL,
})

export const familyTodayScenarios: Record<string, RequestHandler[]> = {
  'shell-today-parent:default': [
    http.get(`${API}/academics/students`, () => HttpResponse.json({ items: KIDS, hasMore: false })),
    http.get(`${API}/academics/students/:studentId/attendance`, ({ params }) =>
      HttpResponse.json({
        items: [
          {
            id: `att-${params.studentId}`,
            studentId: params.studentId,
            date: '2026-12-16',
            status: 'present',
            createdAt: ARRIVED[String(params.studentId)],
            updatedAt: ARRIVED[String(params.studentId)],
          },
        ],
        hasMore: false,
      }),
    ),
    http.get(`${API}/academics/students/:studentId/sections`, ({ params }) =>
      HttpResponse.json(params.studentId === 'stu-aarav' ? [{ sectionId: 'sec-aarav-sci', sectionName: '6 B', courseId: 'sci-6', courseName: 'Science' }] : []),
    ),
    http.get(`${API}/academics/classwork`, ({ request }) =>
      HttpResponse.json({
        sectionId: new URL(request.url).searchParams.get('sectionId'),
        topics: [],
        items: [homework('cw-1', 'Light and shadows worksheet'), homework('cw-2', 'Chapter 7 questions')],
      }),
    ),
    http.get(`${API}/finance/schools/:schoolId/invoices`, ({ request }) => {
      const student = new URL(request.url).searchParams.get('studentId')
      return HttpResponse.json({ items: student === 'stu-aarav' ? [invoice] : [], hasMore: false })
    }),
    http.get(`${API}/calendar-blocks`, () =>
      HttpResponse.json({
        items: [
          block('b-exams', 'Second term exams begin', '2026-12-18', '2026-12-18', 'exam_block'),
          block('b-ptm', 'Grade 6 parent meeting', '2026-12-24', '2026-12-24', 'event_block'),
        ],
        hasMore: false,
      }),
    ),
  ],
}
