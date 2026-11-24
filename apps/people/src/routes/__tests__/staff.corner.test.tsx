/**
 * Staff Directory — ⑧ Attention Corner + ⑨ Selection Context Bar (T5.2)
 *
 * Verifies the migrated page:
 * - corner signals use the same ids as the Overview: unassigned-department
 *   from the UNFILTERED roster, no-system-access from the staff summary; both
 *   auto-resolve on rerender when records heal
 * - `[]` while the roster and summary load → quiet all-clear pill
 * - selecting rows morphs the toolbar into the selection bar with the
 *   Export selected / Archive selected actions; Archive is visibly locked
 *   without the staff:delete permission
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'

// ── Controlled state read by the hoisted mocks at render time ──────────────
let rosterData: Array<Record<string, unknown>> = []
let rosterLoading = false
let rosterHasMore = false
let summaryData: Record<string, unknown> | undefined
let canDelete = true
let tenantAdmin = true
let summaryRestricted = false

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
        'dataTable.selection.aria': 'Selection actions',
        'dataTable.selection.selected': `${params?.count ?? 0} selected`,
        'dataTable.selection.selectAll': `Select all ${params?.count ?? 0}`,
        'dataTable.selection.clear': 'Clear selection',
        'staffDirectory.bulk.exportSelected': 'Export selected',
        'staffDirectory.bulk.deleteSelected': 'Archive selected',
        'staffDirectory.bulk.requiresDelete': 'Requires permission to archive staff',
        'staffDirectory.searchPlaceholder': 'Search by name or email...',
        'staffDirectory.title': 'Staff Directory',
        'quickFilters.all': 'All',
        'quickFilters.teacher': 'Teachers',
        'quickFilters.principal': 'Principal',
        'quickFilters.support': 'Support',
        'filters.allRoles': 'All Roles',
        'filters.exportCsv': 'Export CSV',
      }
      return map[key] ?? key
    },
  }),
}))

vi.mock('../../stores/app.store', () => ({
  useActiveSchoolId: () => 'school-1',
}))

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string) => (action === 'delete' ? canDelete : true),
  useIsTenantAdmin: () => tenantAdmin,
}))

vi.mock('../../hooks', () => ({
  staffKeys: { list: (filters?: Record<string, unknown>) => ['staff', 'list', { ...filters }] },
  useStaffList: () => ({
    items: rosterData,
    isLoading: rosterLoading,
    error: null,
    refetch: vi.fn(),
    totalLoaded: rosterData.length,
    hasMore: rosterHasMore,
    isFetchingNextPage: false,
    loadMore: vi.fn(),
    partial: false,
  }),
  useStaffSummary: () => ({ data: summaryData, restricted: summaryRestricted }),
  useModalState: () => ({
    mode: null,
    data: null,
    openCreate: vi.fn(),
    openEdit: vi.fn(),
    openDelete: vi.fn(),
    close: vi.fn(),
  }),
}))

// Keep the REAL StaffTable (the selection bar renders through it); stub the
// modals/drawer that pull in heavy dependency trees.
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
    hireDate: '2026-01-15',
    ...overrides,
  }
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <StaffPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  rosterLoading = false
  rosterHasMore = false
  rosterData = []
  summaryData = undefined
  summaryRestricted = false
  tenantAdmin = true
  canDelete = true
})

afterEach(() => {
  cleanup()
  resetSchoolContext()
})

describe('Staff Directory — ⑧ Attention Corner', () => {
  it('derives the warn signal from the roster and the info signal from the summary', () => {
    rosterData = [
      makeStaff({ staffId: 'st-1' }),
      makeStaff({ staffId: 'st-2', departmentName: undefined }),
      makeStaff({ staffId: 'st-3', userId: undefined, accessStatus: 'none' }),
    ]
    summaryData = makeSummary({ active: 2, none: 1 })
    renderPage()

    const pill = screen.getByTestId('attention-pill')
    expect(pill).toHaveTextContent(/^1 capacity\s*1 data quality\s*need attention$/)

    fireEvent.click(pill)
    const region = screen.getByRole('region', { name: 'Needs attention' })
    expect(region.textContent).toContain('1 staff not assigned to a department')
    expect(region.textContent).toContain('1 staff have no system access')
    expect(region.textContent).toContain('Capacity')
    expect(region.textContent).toContain('Data quality')
  })

  it('auto-resolves on rerender when the records heal', () => {
    rosterData = [makeStaff({ staffId: 'st-1', departmentName: undefined, accessStatus: 'none' })]
    summaryData = makeSummary({ none: 1 })
    const { rerender } = renderPage()
    expect(screen.getByTestId('attention-pill').textContent).toContain('need attention')

    rosterData = [makeStaff({ staffId: 'st-1' })]
    summaryData = makeSummary({ active: 1 })
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <StaffPage />
      </QueryClientProvider>,
    )
    expect(screen.getByTestId('attention-pill').textContent).toContain('All clear')
  })

  it('emits no signals while the roster and summary load', () => {
    rosterLoading = true
    renderPage()
    expect(screen.getByTestId('attention-pill').textContent).toContain('All clear')
  })
})

describe('Staff Directory — ⑨ Selection Context Bar', () => {
  it('morphs the toolbar into the bar with Export/Archive on select-all', () => {
    rosterData = [makeStaff({ staffId: 'st-1' }), makeStaff({ staffId: 'st-2' })]
    renderPage()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }))
    const bar = screen.getByRole('toolbar', { name: 'Selection actions' })
    expect(bar.textContent).toContain('2 selected')
    expect(within(bar).getByRole('button', { name: /Export selected/ })).toBeTruthy()
    expect(within(bar).getByRole('button', { name: /Archive selected/ })).toBeTruthy()
    // The default toolbar (search) is replaced — same footprint, no stacking.
    expect(screen.queryByPlaceholderText('Search by name or email...')).toBeNull()
  })

  it('shows Archive visibly locked without the staff:delete permission', () => {
    canDelete = false
    rosterData = [makeStaff({ staffId: 'st-1' })]
    renderPage()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }))
    const bar = screen.getByRole('toolbar', { name: 'Selection actions' })
    // Locked actions stay visible + focusable (lock glyph + reason tooltip)
    // and carry aria-disabled — the spec's "visible role locks" contract.
    const deleteBtn = within(bar).getByRole('button', { name: /Archive selected/ })
    expect(deleteBtn.getAttribute('aria-disabled')).toBe('true')
    expect(deleteBtn.getAttribute('title')).toBe('Requires permission to archive staff')
  })
})

describe('Staff Directory — counts by role', () => {
  const tile = (label: string) => screen.getAllByRole('status').find((el) => el.getAttribute('aria-label')?.startsWith(`${label}:`)) as HTMLElement

  it('shows no count by role while more of the roster is still on the server, and says why', () => {
    rosterHasMore = true
    rosterData = [makeStaff({ staffId: 'st-1' })]
    summaryData = makeSummary({ active: 1 })
    renderPage()
    for (const label of ['stats.teachers', 'stats.supportStaff']) {
      expect(tile(label).getAttribute('aria-label')).toBe(`${label}: —`)
      expect(tile(label).textContent).toContain('stats.tags.countedWhenLoaded')
      expect(tile(label).textContent).not.toContain('+')
    }
  })

  it('counts the whole roster once it is loaded, with none yet for an empty role', () => {
    rosterData = [makeStaff({ staffId: 'st-1' }), makeStaff({ staffId: 'st-2' })]
    summaryData = makeSummary({ active: 2 })
    renderPage()
    expect(tile('stats.teachers').getAttribute('aria-label')).toBe('stats.teachers: 2')
    expect(tile('stats.supportStaff').getAttribute('aria-label')).toBe('stats.supportStaff: 0')
    expect(tile('stats.supportStaff').textContent).toContain('stats.tags.noneYet')
    expect(tile('stats.supportStaff').textContent).not.toContain('+')
  })
})

describe('Staff Directory — dates', () => {
  it('shows the hire date in Bikram Sambat first, with the Gregorian date beneath', () => {
    broadcastSchoolChange('school-1', 'active', { ...SYSTEM_DEFAULTS, timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' })
    rosterData = [makeStaff({ staffId: 'st-1', hireDate: '2026-01-15' })]
    renderPage()
    const bs = screen.getByText('2 Magh 2082')
    expect(bs.nextElementSibling?.textContent).toBe('Jan 15, 2026')
  })
})

describe('Staff Directory — role gating', () => {
  it('offers Add Staff Member only to a TenantAdmin', () => {
    renderPage()
    expect(screen.getAllByRole('button', { name: /staffDirectory\.addStaff/ }).length).toBeGreaterThan(0)
    cleanup()
    tenantAdmin = false
    renderPage()
    expect(screen.queryByRole('button', { name: /staffDirectory\.addStaff/ })).toBeNull()
  })

  it('labels Total staff for the role when the summary is not theirs to read', () => {
    summaryRestricted = true
    renderPage()
    expect(screen.getByRole('status', { name: /stats\.totalStaff/ }).textContent).toContain('stats.tags.notForRole')
  })
})
