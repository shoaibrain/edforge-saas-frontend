/**
 * People Overview — ⑧ Attention Corner (header-zone-spec §7b)
 *
 * Verifies the corner derives its signals from live data:
 * - unassigned-department (warn, from the roster) + no-system-access (info,
 *   from the staff summary) appear with counts
 * - Total and System access read the summary, not the loaded rows
 * - the shade lists both signals with their SABER domain tags
 * - signals auto-resolve on rerender when the underlying records heal
 * - `[]` while the query loads → quiet all-clear pill, no signal rows
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

// ── Controlled query state (read by the hoisted hook mocks at render time) ──
let staffData: Array<Record<string, unknown>> = []
let staffLoading = false
let summaryData: Record<string, unknown> | undefined
let summaryRestricted = false
let tenantAdmin = true

function makeSummary(byAccessStatus: Partial<Record<'none' | 'invited' | 'active' | 'disabled', number>> = {}) {
  const access = { none: 0, invited: 0, active: 0, disabled: 0, ...byAccessStatus }
  const total = access.none + access.invited + access.active + access.disabled
  return {
    schoolId: 'school-1',
    total,
    byEmploymentStatus: { active: total, on_leave: 0, suspended: 0, terminated: 0, retired: 0, resigned: 0 },
    byEmploymentType: { full_time: total, part_time: 0, contract: 0, temporary: 0, volunteer: 0 },
    byAccessStatus: access,
  }
}

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      const map: Record<string, string> = {
        'headerZone.needAttention': 'need attention',
        'headerZone.allClear': 'All clear',
        'headerZone.region': 'Needs attention',
        'headerZone.domains.capacity': 'Capacity',
        'headerZone.domains.dataQuality': 'Data quality',
        'overview.signals.unassignedTitle': `${params?.count ?? 0} staff not assigned to a department`,
        'overview.signals.noAccessTitle': `${params?.count ?? 0} staff have no system access`,
        'overview.signals.openDirectory': 'Open staff directory',
      }
      return map[key] ?? key
    },
  }),
}))

vi.mock('@edforge/abac', () => ({ useIsTenantAdmin: () => tenantAdmin }))

vi.mock('../../stores/app.store', () => ({
  useActiveSchoolId: () => 'school-1',
}))

vi.mock('../../hooks', () => ({
  useStaffList: () => ({ items: staffData, isLoading: staffLoading, hasMore: false }),
  useStaffSummary: () => ({ data: summaryData, restricted: summaryRestricted }),
  useModalState: () => ({
    mode: null,
    openCreate: vi.fn(),
    openEdit: vi.fn(),
    close: vi.fn(),
  }),
}))

vi.mock('../../components/staff', () => ({
  CreateUserModal: () => null,
}))
vi.mock('../../components/staff/StaffRoleChip', () => ({
  StaffRoleChip: () => null,
}))
vi.mock('../../components/staff/StaffRoleBadge', () => ({
  getRoleI18nKey: (role: string) => role,
}))

import { Overview } from '../overview'

function makeStaff(overrides: Record<string, unknown>) {
  return {
    staffId: `st-${Math.random().toString(36).slice(2, 8)}`,
    firstName: 'Asha',
    lastSurname: 'Rai',
    email: 'asha@example.edu.np',
    role: 'teacher',
    employmentStatus: 'active',
    userId: 'user-1',
    accessStatus: 'active',
    departmentName: 'Science',
    createdAt: '2026-01-15T00:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  window.localStorage.clear()
  staffLoading = false
  staffData = []
  summaryData = undefined
  summaryRestricted = false
  tenantAdmin = true
})

afterEach(cleanup)

describe('People Overview — ⑧ Attention Corner', () => {
  it('derives warn + info signals from the live staff list', () => {
    staffData = [
      makeStaff({ staffId: 'st-1' }), // healthy
      makeStaff({ staffId: 'st-2', departmentName: undefined }), // → capacity warn
      makeStaff({ staffId: 'st-3', departmentName: null }), // → capacity warn
      makeStaff({ staffId: 'st-4', userId: undefined, accessStatus: 'none' }), // → data-quality info
      makeStaff({ staffId: 'st-5', employmentStatus: 'terminated', accessStatus: 'disabled' }),
      makeStaff({ staffId: 'st-6', accessStatus: undefined }),
    ]
    summaryData = makeSummary({ active: 4, none: 1, disabled: 1 })
    render(<Overview />)

    const pill = screen.getByTestId('attention-pill')
    // One signal in each domain, each count named by its domain.
    expect(pill).toHaveTextContent(/^1 capacity\s*1 data quality\s*need attention$/)

    fireEvent.click(pill)
    const region = screen.getByRole('region', { name: 'Needs attention' })
    expect(region.textContent).toContain('2 staff not assigned to a department')
    expect(region.textContent).toContain('1 staff have no system access')
    expect(region.textContent).toContain('Capacity')
    expect(region.textContent).toContain('Data quality')
  })

  it('auto-resolves signals on rerender when the records heal', () => {
    staffData = [makeStaff({ staffId: 'st-1', departmentName: undefined, userId: undefined, accessStatus: 'none' })]
    summaryData = makeSummary({ none: 1 })
    const { rerender } = render(<Overview />)
    expect(screen.getByTestId('attention-pill').textContent).toContain('need attention')

    // Same query, healed data (department assigned + account provisioned):
    // the corner derives on render, so the signals disappear without any
    // dismiss/ack interaction.
    staffData = [makeStaff({ staffId: 'st-1' })]
    summaryData = makeSummary({ active: 1 })
    rerender(<Overview />)
    const pill = screen.getByTestId('attention-pill')
    expect(pill.textContent).toContain('All clear')
    expect(pill.textContent).not.toContain('need attention')
  })

  it('reads Total and System access from the summary, not the loaded rows', () => {
    staffData = [makeStaff({ staffId: 'st-1' }), makeStaff({ staffId: 'st-2' })]
    summaryData = makeSummary({ active: 14, invited: 2, none: 3, disabled: 3 })
    render(<Overview />)
    expect(screen.getByRole('status', { name: 'stats.totalStaff: 22' })).toBeTruthy()
    expect(screen.getByRole('status', { name: 'stats.systemAccess: 14' })).toBeTruthy()
  })

  it('emits no signals while the staff query is loading', () => {
    staffLoading = true
    staffData = []
    render(<Overview />)
    expect(screen.getByTestId('attention-pill').textContent).toContain('All clear')
    expect(screen.queryByRole('region', { name: 'Needs attention' })).toBeNull()
  })
})

describe('People Overview — role gating', () => {
  it('offers Add Staff Member only to a TenantAdmin, who alone may create staff', () => {
    render(<Overview />)
    expect(screen.getByRole('button', { name: /staffDirectory\.addStaff/ })).toBeTruthy()
    cleanup()
    tenantAdmin = false
    render(<Overview />)
    expect(screen.queryByRole('button', { name: /staffDirectory\.addStaff/ })).toBeNull()
  })

  it('labels the summary tiles for the role instead of a failed read', () => {
    summaryRestricted = true
    render(<Overview />)
    expect(screen.getByRole('status', { name: 'stats.totalStaff: —' }).textContent).toContain('stats.tags.notForRole')
    expect(screen.getByRole('status', { name: 'stats.systemAccess: —' }).textContent).toContain('stats.tags.notForRole')
  })
})
