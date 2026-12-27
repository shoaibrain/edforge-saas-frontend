import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'
import { apiGet } from '@edforge/api-client'
import type * as ApiClient from '@edforge/api-client'
// Own-record marks only here; FamilyTab.sibling-restriction holds the brothers' and sisters' rule.
vi.mock('../../../../hooks/useGuardianReach', () => ({ useGuardianReach: () => (g: { contactRestricted?: boolean }) => (g.contactRestricted ? 'restricted' : 'allowed') }))

import { FamilyTab } from '../FamilyTab'

vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<typeof ApiClient>()), apiGet: vi.fn() }))

const student = {
  studentId: 'stu-1',
  firstName: 'Aarav',
  lastName: 'Thapa',
  guardians: [
    {
      guardianId: 'g-1',
      firstName: 'Maya',
      lastName: 'Thapa',
      relationship: 'mother',
      phone: '+9779800000001',
      isPrimary: true,
      linkStatus: 'linked',
    },
  ],
  emergencyContacts: [],
} as never

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(cleanup)

function renderWithUser(user: Record<string, unknown>) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <ABACContext.Provider value={{ user } as never}>
      <QueryClientProvider client={qc}>
        <FamilyTab student={student} />
      </QueryClientProvider>
    </ABACContext.Provider>,
  )
}

describe('FamilyTab guardian presence (#1158)', () => {
  it('shows coarse-only presence and Send on WhatsApp when guardian has not opened EdForge yet', async () => {
    vi.mocked(apiGet).mockResolvedValueOnce({ items: [{ userId: 'g-1', band: 'never', coarse: true }] })
    renderWithUser({ id: 'u-staff', globalRole: 'TenantUser', assignments: { s1: 'Teacher' } })

    expect(await screen.findByText("Hasn't opened EdForge yet")).toBeInTheDocument()
    const wa = screen.getByRole('link', { name: 'Send on WhatsApp' })
    expect(wa).toHaveAttribute('href', expect.stringContaining('https://wa.me/9779800000001'))
  })

  it('never fetches or shows presence to Parent or Student users', async () => {
    renderWithUser({ id: 'u-parent', globalRole: 'Parent', assignments: {} })

    expect(screen.getByText('Maya Thapa')).toBeInTheDocument()
    expect(apiGet).not.toHaveBeenCalled()
    expect(screen.queryByText("Hasn't opened EdForge yet")).not.toBeInTheDocument()
  })
})
