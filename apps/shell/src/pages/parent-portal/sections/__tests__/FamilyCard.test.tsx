/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const SCHOOL = '22222222-2222-4222-8222-222222222222'
const CHILD = '33333333-3333-4333-8333-333333333333'
const SIBLING = '44444444-4444-4444-8444-444444444444'

const setActiveChildId = vi.fn()
vi.mock('../../../../lib/api', () => ({ apiGet: vi.fn() }))
vi.mock('../../ParentPortalLayout', () => ({
  useParentPortal: () => ({
    children: [{ studentId: CHILD }, { studentId: SIBLING }],
    activeChild: { studentId: CHILD },
    setActiveChildId,
  }),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, string>) => (o ? `${k} ${Object.values(o).join(' ')}` : k) }),
}))

import { apiGet } from '../../../../lib/api'
import { PortalRoleProvider } from '../../../../lib/portal-role'
import { FamilyCard } from '../FamilyCard'

const mockedGet = apiGet as unknown as ReturnType<typeof vi.fn>

const FAMILY = {
  id: 'f-1',
  schoolId: SCHOOL,
  name: 'Example family',
  primaryContact: { name: 'Contact person', phone: '9800000000' },
  createdBy: 'staff',
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}

function envelope(statusCode: number, errorCode: string, code: string | undefined, message: string) {
  return Object.assign(new Error(message), {
    response: { status: statusCode, data: { statusCode, errorCode, ...(code ? { code } : {}), message, path: `/academics/students/${CHILD}/family` } },
  })
}

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <PortalRoleProvider value="Parent">
        <FamilyCard studentId={CHILD} schoolId={SCHOOL} />
      </PortalRoleProvider>
    </QueryClientProvider>,
  )
}

describe('FamilyCard', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    setActiveChildId.mockReset()
  })

  it('reads the own-family view as a Parent and shows the family, its contact and the other children', async () => {
    mockedGet.mockResolvedValue({ family: FAMILY, siblings: [{ studentId: SIBLING, studentName: 'Second child', gradeLevel: '5' }] })
    renderCard()

    expect(await screen.findByText('Example family')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledWith(`/academics/students/${CHILD}/family`, { schoolId: SCHOOL }, { meta: { roleContext: 'Parent' } })
    expect(screen.getByText('Contact person · 9800000000')).toBeInTheDocument()
    expect(screen.getByText('Second child')).toBeInTheDocument()
    expect(screen.getByText('family.grade 5')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'family.viewChild Second child' }))
    expect(setActiveChildId).toHaveBeenCalledWith(SIBLING)
  })

  it('shows nothing for a child in no family group', async () => {
    mockedGet.mockResolvedValue({ family: null, siblings: [] })
    const { container } = renderCard()
    await waitFor(() => expect(mockedGet).toHaveBeenCalled())
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('shows nothing while family groups are switched off', async () => {
    mockedGet.mockRejectedValue(envelope(404, 'Not Found', undefined, 'Cannot find resource'))
    const { container } = renderCard()
    await waitFor(() => expect(mockedGet).toHaveBeenCalled())
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('says the school shares family details with staff only', async () => {
    mockedGet.mockRejectedValue(envelope(403, 'Forbidden', 'FAMILIES_STAFF_ONLY', 'Family details are visible to school staff'))
    renderCard()
    expect(await screen.findByText('family.staffOnly')).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledTimes(1)
  })

  it('offers a retry when the scope is unavailable', async () => {
    mockedGet.mockRejectedValue(envelope(503, 'Service Unavailable', 'SCOPE_UNAVAILABLE', 'Unable to resolve data scope right now; try again'))
    renderCard()
    expect(await screen.findByText('access.scopeUnavailable')).toBeInTheDocument()
    const calls = mockedGet.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'access.retry' }))
    await waitFor(() => expect(mockedGet.mock.calls.length).toBeGreaterThan(calls))
  })
})
