/**
 * What waits for a leader's decision, and what the school's one search finds, in the shapes the
 * server answers.
 *
 * Test only: never import this from application code.
 */

import type { ApprovalInboxItemDto, ApprovalInboxKind, ApprovalInboxResponseDto } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleClass, sampleFamily, sampleStudent, staffDto, studentNamed, type SampleStudent } from '.'
import { SECTIONS, STAFF_LEAVE, STUDENT_LEAVE, at } from './day'
import { MONEY_WAITING } from './drawn'
import { LATE_INVOICES, PAYMENTS_TODAY } from './money'
import { studentsListed, type StudentsView } from './students'

const SCHOOL = SAMPLE.school.id

// ── Approvals ───────────────────────────────────────────────────────────────

const staffLeave = (): ApprovalInboxItemDto[] =>
  STAFF_LEAVE.filter((l) => l.status === 'pending').map((l) => {
    const base = `/staff/${l.staffId}/leave/${l.leaveId}`
    return {
      kind: 'staff_leave', id: l.leaveId, title: `${l.staffName}: ${l.leaveType} leave`, since: l.createdAt,
      approve: { method: 'POST', path: `${base}/approve` }, reject: { method: 'POST', path: `${base}/reject` },
      staffLeave: { staffId: l.staffId, staffName: l.staffName ?? '', leaveType: l.leaveType, startDate: l.startDate, endDate: l.endDate, totalDays: l.totalDays },
    }
  })

const studentLeave = (view: StudentsView): ApprovalInboxItemDto[] => {
  const mine = new Set(studentsListed(view).map((s) => s.id))
  return STUDENT_LEAVE.filter((l) => mine.has(l.studentId)).map((l) => {
    const path = `/academics/students/${l.studentId}/leave-requests/${l.leaveId}?schoolId=${SCHOOL}`
    const studentName = name(sampleStudent(l.studentId))
    return {
      kind: 'student_leave', id: l.leaveId, title: `${studentName}: ${l.category} leave`, since: l.requestedAt,
      approve: { method: 'PATCH', path, body: { action: 'approve', version: l.version } }, reject: { method: 'PATCH', path, body: { action: 'reject', version: l.version } },
      studentLeave: { studentId: l.studentId, studentName, category: l.category, fromDate: l.fromDate, toDate: l.toDate, days: l.days, requestedVia: l.requestedVia },
    }
  })
}

const money = (): ApprovalInboxItemDto[] =>
  MONEY_WAITING.map((m) => {
    const s = studentNamed(m.student)
    const id = relatedId(s.id, m.kind === 'refund' ? 'd1000000' : 'd2000000')
    const base = `/finance/schools/${SCHOOL}/${m.kind === 'refund' ? 'refund-requests' : 'agreements'}/${id}`
    const since = at('2027-02-09', '15:20')
    return {
      kind: 'finance', id, title: m.kind === 'refund' ? `Approve refund: ${m.summary}` : 'Activate fee agreement', since,
      approve: { method: 'POST', path: `${base}/${m.kind === 'refund' ? 'approve' : 'activate'}` },
      finance: { type: m.kind, summary: m.summary, studentIds: [s.id], amount: m.amount, currency: SAMPLE.school.currency, requestedAt: since },
    }
  })

/**
 * Leaders decide staff and student leave, a teacher their own students' leave, and only the principal
 * money. The approved panel also names one set of results; it joins with the school's exams.
 */
export function approvalsInbox(persona: string | undefined, view: StudentsView): ApprovalInboxResponseDto {
  const items = [...(view === 'leader' ? staffLeave() : []), ...(view === 'office' ? [] : studentLeave(view)), ...(persona === 'principal' ? money() : [])]
    .sort((a, b) => (a.since ?? '').localeCompare(b.since ?? '') || a.id.localeCompare(b.id))
  const of = (kind: ApprovalInboxKind) => items.filter((i) => i.kind === kind).length
  return {
    schoolId: SCHOOL, total: items.length, items, unavailable: [],
    counts: { staff_leave: of('staff_leave'), results_publish: 0, student_leave: of('student_leave'), guardian_form: 0, finance: of('finance') },
  }
}

// ── Search ──────────────────────────────────────────────────────────────────

type Kind = 'student' | 'staff' | 'contact' | 'section' | 'invoice' | 'receipt'
interface Row { id: string; kind: Kind; schoolId: string; title: string; subtitle?: string; open: Record<string, string> }
interface Entry { row: Row; /** What the words are matched against. */ text: string }

const entry = (kind: Kind, id: string, title: string, subtitle: string, open: Record<string, string>, also = ''): Entry => ({ row: { id, kind, schoolId: SCHOOL, title, subtitle, open }, text: `${title} ${also}`.toLowerCase() })
const gradeOf = (s: SampleStudent) => sampleClass(s.classId).name

/** Rows with a word that starts with what was typed come first, then those that only hold it (never for money), each by name. */
function found(entries: readonly Entry[], q: string, limit: number, held = true) {
  const words = q.trim().toLowerCase()
  const starts = (e: Entry) => ` ${e.text}`.includes(` ${words}`)
  const rows = entries.filter((e) => (held ? e.text.includes(words) : starts(e))).sort((a, b) => Number(starts(b)) - Number(starts(a)) || a.row.title.localeCompare(b.row.title)).map((e) => e.row)
  return { items: rows.slice(0, limit), hasMore: rows.length > limit }
}

/**
 * The three services' halves of the school search (edforge PR 2422). Two things follow the approved
 * screen and are asked of that PR, which does neither yet: a student's second line is their class
 * ("Grade 8 B"; it sends the grade and student number), and a student's name finds their invoices (it
 * finds an invoice by its number only).
 */
export const schoolSearch = {
  academics: (q: string, limit: number, view: StudentsView) => {
    const students = studentsListed(view)
    const families = new Map(students.map((s) => [s.familyId, sampleFamily(s.familyId)]))
    return {
      students: found(students.map((s) => entry('student', s.id, name(s), gradeOf(s), { studentId: s.id }, s.studentNumber)), q, limit),
      contacts: found(
        [...families.values()].flatMap((f) => {
          const children = students.filter((s) => s.familyId === f.id)
          return f.guardians.map((g) => entry('contact', g.id, name(g), `Guardian of ${children.map(name).join(', ')}`, { studentId: children[0].id, guardianId: g.id }))
        }), q, limit),
      sections: found(SECTIONS.map(({ dto }) => entry('section', dto.sectionId, dto.sectionName ?? '', [dto.courseName, dto.primaryTeacherName].filter(Boolean).join(' · '), { sectionId: dto.sectionId }, dto.courseName)), q, limit),
    }
  },
  identity: (q: string, limit: number) => ({
    staff: found(SAMPLE.staff.map(staffDto).map((p) => entry('staff', p.staffId, `${p.firstName} ${p.lastSurname}`, [p.title, p.departmentName].filter(Boolean).join(' · '), { staffId: p.staffId })), q, limit),
  }),
  finance: (q: string, limit: number) => ({
    invoices: found(LATE_INVOICES.map((i) => entry('invoice', i.id, i.invoiceNumber, `${i.studentName} · ${i.status}`, { invoiceId: i.id, studentId: i.studentId }, i.studentName)), q, limit, false),
    receipts: found(PAYMENTS_TODAY.map((p) => entry('receipt', p.id, p.receiptNumber ?? p.id, `${p.studentName} · ${p.status}`, { paymentId: p.id, studentId: p.studentId! })), q, limit, false),
  }),
}
