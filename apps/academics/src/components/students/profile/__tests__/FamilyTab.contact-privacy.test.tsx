/// <reference types="@testing-library/jest-dom" />
/**
 * Guardian contact privacy (CORE-11.B07): staff see a restricted guardian's
 * name with a "Restricted" marker and no contact link or number; a reader whose
 * response had the contact
 * removed sees "Contact hidden".
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

vi.mock('../FamilyGroupPanel', () => ({ FamilyGroupPanel: () => null }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

vi.mock('../../../../hooks/usePresenceSummary', () => ({ usePresenceSummary: () => ({ data: undefined }) }))

// Own-record marks only here; FamilyTab.sibling-restriction holds the brothers' and sisters' rule.
vi.mock('../../../../hooks/useGuardianReach', () => ({ useGuardianReach: () => (g: { contactRestricted?: boolean }) => (g.contactRestricted ? 'restricted' : 'allowed') }))

import { ABACContext } from '@edforge/abac'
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

  it('gives no contact link or number for a restricted guardian, and keeps them for another', async () => {
    const { container } = render(
      <FamilyTab
        student={student([
          guardian({ phone: '+9779800000001', alternatePhone: '+9779800000003', email: 'bina@example.test', contactRestricted: true }),
          guardian({ guardianId: 'g-2', firstName: 'Ram', relationship: 'father', isPrimary: false, phone: '+9779800000002', email: 'ram@example.test' }),
        ])}
        canEdit={false}
      />,
    )
    for (const expand of screen.getAllByRole('button', { name: 'Expand' })) await userEvent.click(expand)
    expect([...container.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))).toEqual(['tel:+9779800000002', 'mailto:ram@example.test'])
    expect(container.textContent).not.toMatch(/9779800000001|9779800000003|bina@example/)
  })

  it('still says restricted to staff whom the server sends no details', () => {
    render(<FamilyTab student={student([guardian({ contactRestricted: true })])} canEdit={false} />)
    expect(screen.getByText('guardian.contactRestricted')).toBeInTheDocument()
    expect(screen.queryByText('guardian.contactHidden')).not.toBeInTheDocument()
  })

  it('shows no marker for an unrestricted guardian', () => {
    render(<FamilyTab student={student([guardian({ phone: '+9779800000001' })])} canEdit={false} />)
    expect(screen.queryByText('guardian.contactRestricted')).not.toBeInTheDocument()
    expect(screen.queryByText('guardian.contactHidden')).not.toBeInTheDocument()
  })

  it.each([
    { phone: '+9779800000001', contactRestricted: true },
    { contactRestricted: true },
    { phone: '+9779800000001', contactRestrictedElsewhere: true },
  ])('never tells a family that an adult is restricted: %o', (marks) => {
    const own = student([guardian(marks)])
    render(
      <ABACContext.Provider value={{ user: { globalRole: 'Parent' } } as never}>
        <FamilyTab student={own} canEdit={false} />
      </ABACContext.Provider>,
    )
    expect(screen.queryByText('guardian.contactRestricted')).not.toBeInTheDocument()
    expect(screen.queryByText('guardian.contactElsewhere')).not.toBeInTheDocument()
    if ('contactRestricted' in marks) expect(screen.queryByText(/9779800000001/)).not.toBeInTheDocument()
  })
})
