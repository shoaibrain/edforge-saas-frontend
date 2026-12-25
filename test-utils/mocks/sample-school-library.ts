/**
 * The library of the US sample school, as the desk's screen draws it: 3,214
 * books, Ethan Carter holding Charlotte's Web, and the books that are late.
 *
 * Test only: never import this from application code.
 */
import { http, HttpResponse, type HttpHandler } from 'msw'
import { SAMPLE, studentNamed } from '../fixtures/sample-school'

const L = '/api/academics/library'
const STAMPED = '2026-08-24T15:00:00.000Z'
const meta = { schoolId: SAMPLE.school.id, createdAt: STAMPED, createdBy: 'library', updatedAt: STAMPED, updatedBy: 'library', version: 1 }

const SHELVES: [string, string, number][] = [
  ['Charlotte’s Web', 'E. B. White', 12],
  ['The Diary of a Young Girl', 'Anne Frank', 9],
  ['Life Science 7', 'Class set', 34],
  ['The Giver', 'Lois Lowry', 18],
  ['Hatchet', 'Gary Paulsen', 15],
  ['Reference and general collection', 'Various', 3126],
]
const LIBRARY_TITLES = SHELVES.map(([title, author, copiesTotal], i) => ({
  ...meta,
  titleId: `title-${i + 1}`,
  title,
  authors: [author],
  subjects: [],
  copiesTotal,
}))

const DESK_STUDENT = 'Ethan Carter'
const loan = (n: number, title: string, who: string, dueOn: string, daysOverdue?: number) => ({
  loanId: `loan-${n}`,
  barcode: `LIB-${1000 + n}`,
  title,
  borrowerType: 'student' as const,
  borrowerId: studentNamed(who).id,
  issuedOn: '2027-01-29',
  dueOn,
  ...(daysOverdue && { daysOverdue }),
})
const atDesk = () => loan(1, 'Charlotte’s Web', DESK_STUDENT, '2027-02-12')
const overdue = () =>
  ['The Diary of a Young Girl', 'Life Science 7', 'The Giver', 'Hatchet'].map((title, i) =>
    loan(
      i + 2,
      title,
      SAMPLE.students.filter((s) => s.gradeLevel === '7' && s.id !== studentNamed(DESK_STUDENT).id)[i].firstName +
        ' ' +
        SAMPLE.students.filter((s) => s.gradeLevel === '7' && s.id !== studentNamed(DESK_STUDENT).id)[i].lastName,
      `2027-02-0${8 - i}`,
      i + 2,
    ),
  )

export function libraryHandlers(): HttpHandler[] {
  return [
    http.get(`${L}/settings`, () => HttpResponse.json({ loanDays: 14, graceDays: 0, finePerDayNpr: 0, maxOpenLoans: 2, maxFineNpr: 0 })),
    http.get(`${L}/titles`, () => HttpResponse.json({ items: LIBRARY_TITLES })),
    http.get(`${L}/loans/overdue`, () => HttpResponse.json({ today: SAMPLE.now.date, items: overdue() })),
    http.get(`${L}/loans`, ({ request }) => {
      const borrower = new URL(request.url).searchParams.get('borrowerId')
      return HttpResponse.json({ items: [atDesk(), ...overdue()].filter((l) => l.borrowerId === borrower) })
    }),
    http.get(`${L}/copies/:barcode`, () => HttpResponse.json({ message: 'No copy has this barcode' }, { status: 404 })),
  ]
}
