/**
 * The record shows a reader only their rows. A field the server leaves out
 * reads "Not shown to you", never "No" or "None", and a contact-restricted
 * guardian never gets Call.
 */
import { describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { recordSees } from '../../../../lib/school/record'
import type { StudentRecordData } from '../useStudentRecord'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }))
const listed = vi.hoisted(() => ({ rows: [] as object[], asked: [] as unknown[] }))
vi.mock('@edforge/api-client/hooks', () => ({
  useRecipients: (_school: string, o: { canRead?: boolean }) => {
    listed.asked.push(o)
    return { rows: o.canRead ? listed.rows : [] }
  },
}))
vi.mock('@edforge/abac', () => ({ usePermission: () => false, usePersonas: () => [] }))
vi.mock('../../../../lib/i18n', () => ({
  useAcademicsI18n: () => ({ t: (key: string) => key, i18n: { t: (key: string) => key, language: 'en' }, formatDate: (d: string) => d, formatNumber: (n: number) => String(n), locale: 'en' }),
}))
vi.mock('../../../../hooks/useFamily', () => ({ useStudentFamily: () => ({ data: { siblings: [] } }) }))
const reads = vi.hoisted(() => ({ guardians: [] as object[], in: true, failed: false }))
vi.mock('../../../../hooks/useContactReach', async () => {
  const { mayReachContact } = await import('@edforge/types')
  return { useContactReach: () => ({ known: reads.in, failed: reads.failed, mayReach: (c: object) => mayReachContact(c, reads.guardians) }) }
})

import { StudentRecord } from '../StudentRecord'

const student = {
  studentId: 's-1',
  schoolId: 'school-1',
  firstName: 'Maya',
  lastName: 'Carter',
  fullName: 'Maya Carter',
  currentGradeLevel: '8',
  status: 'active',
  guardians: [
    { guardianId: 'g1', firstName: 'Sarah', lastName: 'Carter', relationship: 'mother', phone: '555-0100', isPrimary: true, contactRestricted: false },
    { guardianId: 'g2', firstName: 'Dale', lastName: 'Carter', relationship: 'father', phone: '555-0101', isPrimary: false, contactRestricted: true },
  ],
} as never

const data = (persona: StudentRecordData['persona']): StudentRecordData => ({
  schoolId: 'school-1',
  persona,
  sees: recordSees(persona),
  today: '2027-02-10',
  term: null,
  marksFailed: false,
  cards: [],
  cardsFailed: false,
  money: null,
  moneyFailed: false,
  alert: null,
  alertFailed: false,
})

const show = (persona: StudentRecordData['persona'], page: Parameters<typeof StudentRecord>[0]['page'], record = student) =>
  render(<StudentRecord student={record} data={data(persona)} page={page} actions={[]} canEdit={false} />)

describe('student record', () => {
  it('opens a record that has no grade, and says it is not known', () => {
    show('teacher', null, { ...(student as object), currentGradeLevel: undefined } as never)
    expect(screen.getByText(/school\.grade\.unknown/)).toBeInTheDocument()
  })

  it('gives a teacher no fees row and says who reads health', () => {
    show('teacher', null)
    expect(screen.queryByText('studentRecord.fees')).not.toBeInTheDocument()
    expect(screen.getByText('studentRecord.healthClosed')).toBeInTheDocument()
  })

  it('lets a parent write to the homeroom teacher the server lists, and nobody else', () => {
    const taught = { ...(student as object), classrooms: [{ classroomId: 'c1', classroomName: '8 A', teacherName: 'Claire Greene' }] } as never
    const row = (name: string, studentId: string) => ({ party: { kind: 'staff', id: 't1' }, kind: 'staff', name, about: { studentId, name: 'Maya Carter' } })
    listed.rows = [row('Claire Greene', 's-1')]
    show('parent', null, taught)
    expect(screen.getAllByRole('button', { name: 'studentRecord.message' }).length).toBeGreaterThan(0)

    cleanup()
    listed.rows = [row('Claire Greene', 's-2')]
    show('parent', null, taught)
    expect(screen.queryByRole('button', { name: 'studentRecord.message' })).not.toBeInTheDocument()

    cleanup()
    listed.rows = [row('Claire Greene', 's-1')]
    listed.asked.length = 0
    show('teacher', null, taught)
    expect(screen.queryByRole('button', { name: 'studentRecord.message' })).not.toBeInTheDocument()
    expect(listed.asked).not.toContainEqual(expect.objectContaining({ canRead: true }))
  })

  it('falls back to the record for a page the reader may not open', () => {
    show('teacher', 'fees')
    expect(screen.queryByRole('heading', { level: 1, name: 'studentRecord.fees' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: /Maya Carter/ })).toBeInTheDocument()
  })

  it('says a withheld health record is not shown, never that nothing is recorded', () => {
    show('nurse', 'health', { ...(student as object), withheldFields: ['medicalInfo'] } as never)
    expect(screen.getByText('studentRecord.notShown')).toBeInTheDocument()
    expect(screen.queryByText('studentRecord.nothingRecorded')).not.toBeInTheDocument()
  })

  it('keeps plans and notes from a reader without health, and attendance from the accountant', () => {
    show('counselor', 'details')
    expect(screen.queryByText('programs.iep')).not.toBeInTheDocument()
    show('accountant', 'attendance')
    expect(screen.queryByRole('heading', { level: 1, name: 'studentRecord.attendance' })).not.toBeInTheDocument()
  })

  it('says withheld plans and demographics are not shown, never No', () => {
    show('principal', 'details', { ...(student as object), withheldFields: ['medicalInfo', 'specialPrograms', 'accommodations', 'demographics'] } as never)
    expect(screen.getAllByText('studentRecord.notShown')).toHaveLength(7)
    expect(screen.queryByText('yesNo.no')).not.toBeInTheDocument()
  })

  it('offers no number or Call for a guardian marked no contact on a sibling’s record', () => {
    reads.guardians = [{ firstName: 'Sarah', lastName: 'Carter', phone: '555-0100', contactRestricted: true }]
    show('principal', 'family')
    expect(screen.queryByRole('button', { name: /studentRecord.call/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/555-010/)).not.toBeInTheDocument()
    cleanup()
    const { container } = show('principal', null)
    expect(container.querySelector('a[href^="tel:"]')).toBeNull()
    reads.guardians = []
  })

  it('offers no number or Call until the brothers’ and sisters’ records are in', () => {
    reads.in = false
    show('principal', 'family')
    expect(screen.queryByRole('button', { name: /studentRecord.call/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/555-010/)).not.toBeInTheDocument()
    reads.in = true
  })

  it('says to ask the office when a sibling’s record can’t be read, without claiming a mark', () => {
    reads.in = false
    reads.failed = true
    show('teacher', 'family')
    expect(screen.getByText("Sarah Carter")).toBeInTheDocument()
    expect(screen.getAllByText(/studentRecord.askOffice/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /studentRecord.call/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/555-010/)).not.toBeInTheDocument()
    cleanup()
    const { container } = show('teacher', null)
    expect(screen.getAllByText(/studentRecord.askOffice/).length).toBeGreaterThan(0)
    expect(container.querySelector('a[href^="tel:"]')).toBeNull()
    reads.in = true
    reads.failed = false
  })

  it('never tells a family which adult is restricted', () => {
    show('parent', 'family')
    expect(screen.getByText('Dale Carter')).toBeInTheDocument()
    expect(screen.queryByText(/studentRecord.contactRestricted/)).not.toBeInTheDocument()
    expect(screen.queryByText(/555-0101/)).not.toBeInTheDocument()
  })

  it('offers no Call for a guardian who must not be contacted', () => {
    show('principal', 'family')
    expect(screen.getAllByRole('button', { name: /studentRecord.call/ })).toHaveLength(1)
    expect(screen.queryByText(/555-0101/)).not.toBeInTheDocument()
  })
})
