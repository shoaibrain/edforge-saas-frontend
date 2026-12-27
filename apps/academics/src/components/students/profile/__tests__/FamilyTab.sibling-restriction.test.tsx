/// <reference types="@testing-library/jest-dom" />
/** A "no contact" mark on a brother's or sister's record also covers this child's guardian cards. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

vi.mock('../FamilyGroupPanel', () => ({ FamilyGroupPanel: () => null }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('../../../../hooks/usePresenceSummary', () => ({ usePresenceSummary: () => ({ data: undefined }) }))
vi.mock('../../../../hooks/useFamily', () => ({ useStudentFamily: () => ({ data: { siblings: [{ studentId: 's-2' }] } }) }))
const reads = vi.hoisted(() => ({ guardians: [] as object[], in: true, failed: false }))
vi.mock('../../../../hooks/useContactReach', async () => {
  const { isRestrictedContact, mayReachContact } = await import('@edforge/types')
  return { useContactReach: () => ({ known: reads.in, failed: reads.failed, mayReach: (c: object) => mayReachContact(c, reads.guardians), isRestricted: (c: object) => isRestrictedContact(c, reads.guardians) }) }
})

import { FamilyTab } from '../FamilyTab'

const student = {
  studentId: 's-1',
  schoolId: 'school-1',
  firstName: 'Nisha',
  lastName: 'Rai',
  guardians: [{ guardianId: 'g-1', firstName: 'Ram', lastName: 'Rai', relationship: 'father', isPrimary: true, phone: '+9779800000001', email: 'ram@example.test' }],
  emergencyContacts: [],
} as unknown as StudentProfileResponseDto

afterEach(() => {
  cleanup()
  reads.guardians = []
  reads.in = true
  reads.failed = false
})

const contacts = (container: HTMLElement) => container.querySelectorAll('a[href^="tel:"], a[href^="mailto:"], a[href^="https://wa.me"]')

describe('FamilyTab and the brothers’ and sisters’ records', () => {
  it('gives no number or link, and shows the mark, when a sibling’s record restricts the guardian', () => {
    reads.guardians = [{ firstName: 'Ram', lastName: 'Rai', phone: '+9779800000001', contactRestricted: true }]
    const { container } = render(<FamilyTab student={student} canEdit={false} />)
    expect(contacts(container)).toHaveLength(0)
    expect(screen.getByText('guardian.contactRestricted')).toBeInTheDocument()
  })

  it('gives nothing while the records are still being read, and claims no mark', () => {
    reads.in = false
    const { container } = render(<FamilyTab student={student} canEdit={false} />)
    expect(contacts(container)).toHaveLength(0)
    expect(screen.queryByText('guardian.contactRestricted')).not.toBeInTheDocument()
  })

  it('says to ask the office when a record can’t be read', () => {
    reads.in = false
    reads.failed = true
    const { container } = render(<FamilyTab student={student} canEdit={false} />)
    expect(contacts(container)).toHaveLength(0)
    expect(screen.getByText('guardian.askOffice')).toBeInTheDocument()
    expect(screen.queryByText('guardian.contactRestricted')).not.toBeInTheDocument()
  })

  const emergency = {
    ...student,
    emergencyContacts: [
      { name: 'Ram Rai', relationship: 'father', phone: '9800000001', priority: 1 },
      { name: 'Gita Rai', relationship: 'aunt', phone: '+9779800000009', priority: 2 },
    ],
  } as unknown as StudentProfileResponseDto

  it('holds back an emergency contact who is the marked parent, and keeps the aunt', () => {
    reads.guardians = [{ firstName: 'Ram', lastName: 'Rai', phone: '+9779800000001', contactRestricted: true }]
    const { container } = render(<FamilyTab student={emergency} canEdit={false} />)
    expect([...contacts(container)].map((a) => a.getAttribute('href'))).toEqual(['tel:+9779800000009'])
    expect(container.textContent).not.toContain('9800000001')
  })

  it('gives no emergency number until the records are read', () => {
    reads.in = false
    const { container } = render(<FamilyTab student={emergency} canEdit={false} />)
    expect(contacts(container)).toHaveLength(0)
    expect(container.textContent).not.toMatch(/980000000/)
  })

  it('offers the call when no record restricts the guardian', () => {
    const { container } = render(<FamilyTab student={student} canEdit={false} />)
    expect(container.querySelector('a[href="tel:+9779800000001"]')).not.toBeNull()
  })
})
