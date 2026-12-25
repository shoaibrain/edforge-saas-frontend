/// <reference types="@testing-library/jest-dom" />
/**
 * Guardian contact privacy (CORE-11.B07): staff see a restricted guardian's
 * contact with a "Restricted" marker; a reader whose response had the contact
 * removed sees "Contact hidden".
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

vi.mock('../FamilyGroupPanel', () => ({ FamilyGroupPanel: () => null }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

vi.mock('../../../../hooks/usePresenceSummary', () => ({ usePresenceSummary: () => ({ data: undefined }) }))

import { FamilyTab } from '../FamilyTab'

type Guardian = NonNullable<StudentProfileResponseDto['guardians']>[number]

const guardian = (overrides: Partial<Guardian>): Guardian =>
  ({ guardianId: 'g-1', firstName: 'Bina', lastName: 'Thapa', relationship: 'mother', isPrimary: true, canPickup: true, ...overrides }) as Guardian

const student = (guardians: Guardian[]) =>
  ({ studentId: 's-1', firstName: 'Nisha', lastName: 'Rai', guardians, emergencyContacts: [] }) as unknown as StudentProfileResponseDto

afterEach(() => cleanup())

describe('FamilyTab guardian contact marker', () => {
  it('marks a restricted guardian whose contact the reader still sees', () => {
    render(<FamilyTab student={student([guardian({ phone: '+9779800000001', contactRestricted: true })])} canEdit={false} />)
    expect(screen.getByText('guardian.contactRestricted')).toBeInTheDocument()
    expect(screen.queryByText('guardian.contactHidden')).not.toBeInTheDocument()
  })

  it('gives no Call for a restricted guardian, and keeps it for another', () => {
    const { container } = render(
      <FamilyTab
        student={student([
          guardian({ phone: '+9779800000001', contactRestricted: true }),
          guardian({ guardianId: 'g-2', firstName: 'Ram', relationship: 'father', isPrimary: false, phone: '+9779800000002' }),
        ])}
        canEdit={false}
      />,
    )
    expect([...container.querySelectorAll('a[href^="tel:"]')].map((a) => a.getAttribute('href'))).toEqual(['tel:+9779800000002'])
  })

  it('says the contact is hidden when it was removed for this reader', () => {
    render(<FamilyTab student={student([guardian({ contactRestricted: true })])} canEdit={false} />)
    expect(screen.getByText('guardian.contactHidden')).toBeInTheDocument()
  })

  it('shows no marker for an unrestricted guardian', () => {
    render(<FamilyTab student={student([guardian({ phone: '+9779800000001' })])} canEdit={false} />)
    expect(screen.queryByText('guardian.contactRestricted')).not.toBeInTheDocument()
    expect(screen.queryByText('guardian.contactHidden')).not.toBeInTheDocument()
  })
})
