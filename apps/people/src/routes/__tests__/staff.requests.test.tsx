/**
 * #619: People → Staff reads the staff list once per page load (the table and
 * the unfiltered roster share one query) and takes its counts from
 * `GET /staff/summary`, not from the loaded page.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const SCHOOL = '7f1c2a90-3b4d-4e5f-8a6b-1c2d3e4f5a6b'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiGet, apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

vi.mock('@edforge/i18n', () => ({
  i18n: { t: (key: string) => key },
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params && 'count' in params ? `${key}(${params.count})` : key,
  }),
}))

vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true, useIsTenantAdmin: () => true, useIsSchoolLead: () => true }))

vi.mock('../../components/staff', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    CreateUserModal: () => null,
    EditStaffModal: () => null,
    ArchiveStaffDialog: () => null,
    StaffDrawer: () => null,
    BulkDeleteStaffModal: () => null,
  }
})

import StaffPage from '../staff'

const member = (i: number, overrides: Record<string, unknown> = {}) => ({
  staffId: `st-${i}`,
  firstName: `Staff${i}`,
  lastSurname: 'Rai',
  email: `s${i}@school.example`,
  role: 'teacher',
  employmentStatus: 'active',
  accessStatus: 'active',
  departmentName: 'Science',
  primarySchoolId: SCHOOL,
  ...overrides,
})

const summary = {
  schoolId: SCHOOL,
  total: 22,
  byEmploymentStatus: { active: 17, on_leave: 1, suspended: 0, terminated: 3, retired: 1, resigned: 0 },
  byEmploymentType: { full_time: 15, part_time: 4, contract: 3, temporary: 0, volunteer: 0 },
  byAccessStatus: { none: 3, invited: 2, active: 14, disabled: 3 },
}

const callsTo = (url: string) => apiGet.mock.calls.filter(([u]) => u === url)

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <StaffPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  window.history.replaceState(null, '', '/people/staff')
  apiGet.mockReset()
  apiGet.mockImplementation(async (url: string) => {
    if (url === '/staff/summary') return summary
    if (url === '/staff') {
      return {
        items: [member(1), member(2, { role: 'support_staff', employmentStatus: 'terminated', accessStatus: 'disabled' })],
        hasMore: true,
        lastEvaluatedKey: 'next',
      }
    }
    throw new Error(`unexpected ${url}`)
  })
})

afterEach(cleanup)

describe('People → Staff requests and counts', () => {
  it('reads the staff list once and the summary once', async () => {
    renderPage()
    expect(await screen.findByText('Staff1 Rai')).toBeTruthy()
    await waitFor(() => expect(callsTo('/staff/summary')).toHaveLength(1))
    expect(callsTo('/staff')).toHaveLength(1)
    expect(callsTo('/staff')[0][1]).toEqual({ limit: 20, schoolId: SCHOOL })
    expect(callsTo('/staff/summary')[0][1]).toEqual({ schoolId: SCHOOL })
  })

  it('takes Total and System access from the summary, not the loaded rows', async () => {
    renderPage()
    expect(await screen.findByRole('status', { name: 'stats.totalStaff: 22' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'stats.systemAccess: 14' })).toBeTruthy()
    expect(screen.getByText('stats.tags.activeCount(17)')).toBeTruthy()
    expect(screen.getByText('stats.tags.noAccess(3)')).toBeTruthy()
    expect(screen.queryByText('stats.tags.allActive')).toBeNull()
  })

  it('shows no count by role while more staff are on the server, and says why', async () => {
    renderPage()
    const teachers = await screen.findByRole('status', { name: 'stats.teachers: —' })
    expect(teachers.textContent).toContain('stats.tags.countedWhenLoaded')
    expect(screen.getByRole('status', { name: 'stats.supportStaff: —' }).textContent).toContain('stats.tags.countedWhenLoaded')
    expect(screen.queryByRole('status', { name: /\+$/ })).toBeNull()
  })

  it('shows no summary figures when the caller may not read the summary', async () => {
    apiGet.mockImplementation(async (url: string) => {
      if (url === '/staff/summary') {
        throw Object.assign(new Error('forbidden'), {
          response: { status: 403, data: { statusCode: 403, code: 'STAFF_SUMMARY_RESTRICTED' } },
        })
      }
      return { items: [member(1)], hasMore: false }
    })
    renderPage()
    expect(await screen.findByText('Staff1 Rai')).toBeTruthy()
    await waitFor(() => expect(callsTo('/staff/summary')).toHaveLength(1))
    expect(screen.getByRole('status', { name: 'stats.totalStaff: —' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'stats.systemAccess: —' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'stats.teachers: 1' })).toBeTruthy()
  })
})
