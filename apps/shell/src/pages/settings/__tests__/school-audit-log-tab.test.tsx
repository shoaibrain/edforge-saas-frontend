/**
 * School detail → Audit log (?tab=audit-log renders AuditLogTab), mocked at
 * the apiGet boundary: changes read as "Field: before → after" lines with the
 * school's names for things, the action filter goes to the server, and a
 * refusal reads in plain words.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import type * as ApiClient from '@edforge/api-client'

vi.mock('@edforge/api-client', async (original) => ({ ...(await original<typeof ApiClient>()), apiGet: vi.fn() }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ availableSchools: [{ id: 'school-hill', name: 'Hillside School' }] }) }))

import { apiGet } from '@edforge/api-client'
import AuditLogTab from '../tabs/AuditLogTab'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const ACTOR = 'aaaaaaaa-0000-4000-8000-000000000001'

const ENTRIES = [
  {
    auditId: 'l1',
    schoolId: 'school-hill',
    targetEntity: 'CONFIG',
    targetEntityId: 'cfg',
    action: 'update',
    changes: [
      { field: 'name', oldValue: 'Old Hill', newValue: 'Hillside School' },
      { field: 'isActive', oldValue: true, newValue: false },
    ],
    changedBy: ACTOR,
    changedAt: '2026-11-24T06:00:00.000Z',
    severity: 'high',
    reason: 'Rename after the merger',
  },
]

function render$() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <AuditLogTab schoolId="school-hill" />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  vi.clearAllMocks()
  broadcastSchoolChange('school-hill', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat', dateFormat: 'DD/MM/YYYY' })
  mock(apiGet).mockImplementation(async (url: string) => {
    if (url === `/users/${ACTOR}/display-name`) return { userId: ACTOR, displayName: 'Asha Admin' }
    if (url.startsWith('/schools/school-hill/audit-log')) return { items: ENTRIES, hasMore: false }
    throw new Error(`unexpected GET ${url}`)
  })
})
afterEach(() => resetSchoolContext())

describe('School audit log tab', () => {
  it('shows each change as a readable line, not raw JSON', async () => {
    render$()
    const log = await screen.findByRole('region', { name: 'Audit log' })
    expect(await within(log).findByText('Configuration updated')).toBeInTheDocument()
    expect(await within(log).findByText('By Asha Admin')).toBeInTheDocument()
    expect(within(log).getByText('Marked as an important change')).toBeInTheDocument()
    expect(within(log).getByText('Reason: Rename after the merger')).toBeInTheDocument()
    const changes = within(log).getByRole('list', { name: 'Changes' })
    expect(changes).toHaveTextContent('Name: Old Hill → changed to Hillside School')
    expect(changes).toHaveTextContent('Active: Yes → changed to No')
    expect(log.textContent).not.toMatch(/[{}[\]]/)
    expect(apiGet).toHaveBeenCalledWith('/schools/school-hill/audit-log')
  })

  it('sends the action filter to the server', async () => {
    render$()
    await screen.findByText('Configuration updated')
    fireEvent.click(screen.getByRole('button', { name: /Action/ }))
    fireEvent.click(await screen.findByRole('option', { name: 'Deleted' }))
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/schools/school-hill/audit-log?action=delete'))
  })

  it('says a refusal in plain words', async () => {
    mock(apiGet).mockRejectedValue(
      Object.assign(new Error('Request failed with status code 403'), {
        response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Forbidden resource', path: '/schools/school-hill/audit-log' } },
      }),
    )
    render$()
    expect(await screen.findByText("Only an organization admin can read this school's audit log.")).toBeInTheDocument()
  })
})
