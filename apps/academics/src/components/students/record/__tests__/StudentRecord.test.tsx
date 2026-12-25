/**
 * The record shows a reader only their rows. A field the server leaves out
 * reads "Not shown to you", never "No" or "None", and a contact-restricted
 * guardian never gets Call.
 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { recordSees } from '../../../../lib/school/record'
import type { StudentRecordData } from '../useStudentRecord'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }))
vi.mock('../../../../lib/i18n', () => ({
  useAcademicsI18n: () => ({ t: (key: string) => key, i18n: { t: (key: string) => key, language: 'en' }, formatDate: (d: string) => d, formatNumber: (n: number) => String(n), locale: 'en' }),
}))
vi.mock('../../../../hooks/useFamily', () => ({ useStudentFamily: () => ({ data: { siblings: [] } }) }))
// The guardian records of the whole family, as `useContactReach` would have read them.
const family = vi.hoisted(() => ({ known: true, guardians: [] as { phone?: string; firstName?: string; lastName?: string; contactRestricted?: boolean }[] }))
vi.mock('../../../../hooks/useContactReach', async () => {
  const { mayReachContact } = await import('@edforge/types')
  return { useContactReach: () => ({ known: family.known, mayReach: (c: Parameters<typeof mayReachContact>[0]) => mayReachContact(c, family.known ? family.guardians : undefined) }) }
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
  it('gives a teacher no fees row and says who reads health', () => {
    show('teacher', null)
    expect(screen.queryByText('studentRecord.fees')).not.toBeInTheDocument()
    expect(screen.getByText('studentRecord.healthClosed')).toBeInTheDocument()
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

  it('offers no Call for a guardian who must not be contacted', () => {
    show('principal', 'family')
    expect(screen.getAllByRole('button', { name: /studentRecord.call/ })).toHaveLength(1)
    expect(screen.queryByText(/555-0101/)).not.toBeInTheDocument()
  })

  it('offers no Call or number while a sister’s record marks the same person no contact, or before the records are read', () => {
    for (const state of [{ known: true, guardians: [{ phone: '555-0100', firstName: 'Sarah', lastName: 'Carter', contactRestricted: true }] }, { known: false, guardians: [] }]) {
      Object.assign(family, state)
      const { unmount } = show('teacher', 'family')
      expect(screen.queryByRole('button', { name: /studentRecord.call/ })).not.toBeInTheDocument()
      expect(screen.queryByText(/555-010/)).not.toBeInTheDocument()
      unmount()
    }
    Object.assign(family, { known: true, guardians: [] })
  })
})
