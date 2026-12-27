/// <reference types="@testing-library/jest-dom" />
/**
 * FamilyTab — portal link status and the one action that links or repairs it.
 *
 * The badge reads the server's `linkStatus`, never `hasPortalAccess` (which
 * can read true while the account link is gone). The action follows the
 * status: none for linked or invited guardians, "Give portal access" when no
 * link was ever asked for, "Repair link" when it is missing, "Try again" when
 * it failed; and only with an email to link from.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, fireEvent, screen, within } from '@testing-library/react'

// The billing family-group panel consumes the M0 useFamily hooks; it is not
// under test here, so it is stubbed out to keep this suite query-client free.
vi.mock('../FamilyGroupPanel', () => ({
  FamilyGroupPanel: () => <div data-testid="mock-family-group-panel" />,
}))

// i18n is not initialized in the unit test environment (repo convention).
// Echo the key so assertions are independent of the loaded resource bundle.
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      if (opts && 'defaultValue' in opts) return String(opts.defaultValue)
      return key
    },
  }),
}))

vi.mock('../../../../hooks/usePresenceSummary', () => ({ usePresenceSummary: () => ({ data: undefined }) }))

// Own-record marks only here; FamilyTab.sibling-restriction holds the brothers' and sisters' rule.
vi.mock('../../../../hooks/useGuardianReach', () => ({ useGuardianReach: () => (g: { contactRestricted?: boolean }) => (g.contactRestricted ? 'restricted' : 'allowed') }))

import { FamilyTab } from '../FamilyTab'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'

type Guardian = NonNullable<StudentProfileResponseDto['guardians']>[number]


function makeGuardian(overrides: Partial<Guardian> = {}): Guardian {
  return {
    guardianId: 'g-1',
    firstName: 'Bina',
    lastName: 'Thapa',
    relationship: 'mother',
    email: 'guardian.one@example.test',
    phone: '+9779800000000',
    isPrimary: true,
    hasPortalAccess: false,
    canPickup: true,
    ...overrides,
  } as Guardian
}

function makeStudent(guardians: Guardian[]): StudentProfileResponseDto {
  return {
    studentId: 's-1',
    firstName: 'Nisha',
    lastName: 'Rai',
    guardians,
    emergencyContacts: [],
  } as unknown as StudentProfileResponseDto
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FamilyTab — portal link status and repair', () => {
  it('shows the link status, not hasPortalAccess, and offers nothing for a linked guardian', () => {
    render(<FamilyTab student={makeStudent([makeGuardian({ hasPortalAccess: true, linkStatus: 'linked' })])} onRepairLink={vi.fn()} canEdit />)
    expect(screen.getByText('guardian.link.linked')).toBeInTheDocument()
    expect(screen.queryByText('guardian.portalAccess')).toBeNull()
    expect(screen.queryByRole('button', { name: /guardian\.repair/ })).toBeNull()
  })

  it('offers nothing while the invitation is out', () => {
    render(<FamilyTab student={makeStudent([makeGuardian({ linkStatus: 'invited' })])} onRepairLink={vi.fn()} canEdit />)
    expect(screen.getByText('guardian.link.invited')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /guardian\.repair/ })).toBeNull()
  })

  it('repairs a missing link with the guardian', () => {
    const onRepairLink = vi.fn()
    render(<FamilyTab student={makeStudent([makeGuardian({ hasPortalAccess: true, linkStatus: 'missing' })])} onRepairLink={onRepairLink} canEdit />)
    expect(screen.getByText('guardian.link.missing')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'guardian.repair.repair' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'guardian.repair.repair' }))
    expect(onRepairLink).toHaveBeenCalledWith(expect.objectContaining({ guardianId: 'g-1' }))
  })

  it('asks before giving portal access, since it may email the guardian (S-13)', () => {
    const onRepairLink = vi.fn()
    render(<FamilyTab student={makeStudent([makeGuardian()])} onRepairLink={onRepairLink} canEdit />)
    fireEvent.click(screen.getByRole('button', { name: 'guardian.repair.give' }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('guardian.repair.confirmTitle')).toBeInTheDocument()
    expect(within(dialog).getByText('guardian.repair.confirmBody')).toBeInTheDocument()
    expect(onRepairLink).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'actions.cancel' }))
    expect(onRepairLink).not.toHaveBeenCalled()
  })

  it('says why a link failed and offers to try again', () => {
    render(<FamilyTab student={makeStudent([makeGuardian({ linkStatus: 'failed', linkFailureCode: 'ACCOUNT_DISABLED' })])} onRepairLink={vi.fn()} canEdit />)
    expect(screen.getByText('guardian.link.failed')).toBeInTheDocument()
    expect(screen.getByText('guardian.linkFailure.ACCOUNT_DISABLED')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'guardian.repair.retry' })).toBeInTheDocument()
  })

  it('offers portal access to a guardian who never had a link', () => {
    render(<FamilyTab student={makeStudent([makeGuardian()])} onRepairLink={vi.fn()} canEdit />)
    expect(screen.queryByText(/guardian\.link\./)).toBeNull()
    expect(screen.getByRole('button', { name: 'guardian.repair.give' })).toBeInTheDocument()
  })

  it('disables the action while that guardian is being repaired', () => {
    render(<FamilyTab student={makeStudent([makeGuardian({ linkStatus: 'missing' })])} onRepairLink={vi.fn()} repairingId="g-1" canEdit />)
    expect(screen.getByRole('button', { name: 'guardian.repair.repair' })).toBeDisabled()
  })

  it('offers nothing without an email, without a handler, or to a reader who cannot edit', () => {
    const { unmount } = render(<FamilyTab student={makeStudent([makeGuardian({ linkStatus: 'missing', email: undefined })])} onRepairLink={vi.fn()} canEdit />)
    expect(screen.queryByRole('button', { name: /guardian\.repair/ })).toBeNull()
    unmount()
    const second = render(<FamilyTab student={makeStudent([makeGuardian({ linkStatus: 'missing' })])} canEdit />)
    expect(screen.queryByRole('button', { name: /guardian\.repair/ })).toBeNull()
    second.unmount()
    render(<FamilyTab student={makeStudent([makeGuardian({ linkStatus: 'missing' })])} onRepairLink={vi.fn()} canEdit={false} />)
    expect(screen.queryByRole('button', { name: /guardian\.repair/ })).toBeNull()
  })
})
