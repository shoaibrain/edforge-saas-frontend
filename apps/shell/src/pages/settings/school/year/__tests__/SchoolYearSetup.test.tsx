/// <reference types="@testing-library/jest-dom" />
/**
 * School year steps (moved from AcademicSetupTab's tests, SS17) — Set-as-Current UI tests
 * (academic-year-current-flag-bug follow-up to Sprint 2).
 *
 * Sprint 2 originally added `isCurrent`-aware UI to `school-academic-years.tsx`,
 * but that file is orphaned — no production route renders it. The actual
 * `/settings/school/year` page renders these steps through SchoolYearSetup
 * (mounted from `school/year/index.tsx`). These tests pin the UI to the
 * correct component so the bug class can't recur.
 *
 * Scope:
 *  - drift callout when `status='active' && !isCurrent` and no AY is current
 *  - "Current" pill on a designated current AY
 *  - "Not current" pill on an active-but-undesignated AY
 *  - "Set as Current" button hidden when already current / completed
 *  - mutation fires with confirm = true
 *  - mutation suppressed when operator cancels confirm
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ABACContext } from '@edforge/abac'

// ----------------------------------------------------------------------------
// Mocks
// ----------------------------------------------------------------------------

const mockGetAcademicYears = vi.fn()
const mockSetCurrentAcademicYear = vi.fn()

vi.mock('@/services/tenant.service', () => ({
  tenantService: {
    getAcademicYears: (...a: unknown[]) => mockGetAcademicYears(...a),
    setCurrentAcademicYear: (...a: unknown[]) => mockSetCurrentAcademicYear(...a),
    createAcademicYear: vi.fn(),
    updateAcademicYear: vi.fn(),
    updateAcademicYearStatus: vi.fn(),
    createGradingPeriods: vi.fn(),
    getGradingPeriods: () => Promise.resolve([]),
  },
}))

vi.mock('@edforge/ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  DateInput: () => null,
  Field: ({ children }: { children?: unknown }) => children,
  Input: () => null,
  Select: () => null,
}))

// The component renders every label via useTranslation('settings') (step nav,
// pills, drift callout, banner, toasts). Resolve `t` against the REAL en
// settings bundle — with {{param}} interpolation — so assertions on English
// strings match the actual rendered text (robust to i18n key churn; no
// hand-maintained key→value map to drift out of date).
vi.mock('@edforge/i18n', async () => {
  const en = (
    await import('../../../../../../../../packages/i18n/src/locales/en/settings.json')
  ).default as Record<string, unknown>
  const resolve = (key: string): unknown =>
    key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), en)
  const interpolate = (s: string, p?: Record<string, unknown>): string =>
    p ? s.replace(/\{\{(\w+)\}\}/g, (_, k) => (p[k] != null ? String(p[k]) : `{{${k}}}`)) : s
  return {
    useTranslation: () => ({
      t: (key: string, params?: Record<string, unknown>) => {
        const v = resolve(key)
        return typeof v === 'string' ? interpolate(v, params) : key
      },
      // Some steps also read the i18n instance for `.language` (date locale).
      i18n: { language: 'en' },
    }),
  }
})

const mockSessionsRef: { items: unknown[] } = { items: [] }

vi.mock('@/components/year-end/CloseYearButton', () => ({ CloseYearButton: () => null }))

// The year strip's holiday/event marks read the year's days.
vi.mock('@/services/calendar.service', () => ({ getCalendarDates: () => Promise.resolve({ items: [] }) }))

vi.mock('@/hooks/useCalendar', () => ({
  calendarKeys: { dates: (id: string) => ['calendar', 'dates', id] },
  useAcademicSessions: () => ({ data: { items: mockSessionsRef.items } }),
  useCalendarStats: () => ({ data: { totalDays: 0 } }),
  useCalendarDates: () => ({ data: [] }),
  useUpdateCalendarDate: () => ({ mutate: vi.fn(), isPending: false }),
  useGenerateCalendar: () => ({ mutate: vi.fn(), isPending: false }),
  useLocaleHolidays: () => ({ data: [] }),
  useCreateAcademicSession: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateTerm: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteTerm: () => ({ mutate: vi.fn(), isPending: false }),
  useRetireGradingPeriod: () => ({ mutate: vi.fn(), isPending: false }),
  useHolidays: () => ({ data: [] }),
  useCreateHoliday: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useDeleteHoliday: () => ({ mutate: vi.fn(), isPending: false }),
  useHolidaySeeds: () => ({ data: undefined, isPending: true }),
}))

vi.mock('@/lib/shell-context', () => ({
  useTenant: () => ({ archetype: null, country: null }),
  useShell: () => ({ workspaceIsLocked: true, workspaceLockKnown: true, workspaceSettings: null }),
}))

// C.5 — bell-schedule items are wired through a top-level mutable ref so
// individual tests can seed schedules and assert the placeholder-chip render.
const mockBellSchedulesRef: { items: unknown[] } = { items: [] }
// P1 — the Set-as-default mutation is captured here so tests can assert the
// row button fires `setDefault.mutate(bellScheduleId)` exactly once.
const mockSetDefaultBellMutate = vi.fn()
const mockApplyPresetMutate = vi.fn()
vi.mock('@/hooks/useBellSchedules', () => ({
  useBellSchedules: () => ({ data: { items: mockBellSchedulesRef.items } }),
  useCreateBellSchedule: () => ({ mutate: vi.fn(), isPending: false }),
  useApplyBellSchedulePreset: () => ({ mutate: mockApplyPresetMutate, isPending: false }),
  useUpdateBellSchedule: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteBellSchedule: () => ({ mutate: vi.fn(), isPending: false }),
  useSetDefaultBellSchedule: () => ({ mutate: mockSetDefaultBellMutate, isPending: false }),
}))

vi.mock('@/hooks/useClassPeriods', () => ({
  useClassPeriods: () => ({ data: { items: [] } }),
  useCreateClassPeriod: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateClassPeriod: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteClassPeriod: () => ({ mutate: vi.fn(), isPending: false }),
}))

// Mutable so a test can flip the Nepal/PABSON signal that drives which
// bell-schedule templates render.
const mockLocaleRef = { isNepal: false }
vi.mock('@/hooks/useLocaleDefaults', () => ({
  useLocaleDefaults: () => ({
    calendarSystem: mockLocaleRef.isNepal ? 'bikram_sambat' : 'gregorian',
    isNepal: mockLocaleRef.isNepal,
    timezone: 'UTC',
    weekStart: 'sunday',
    weekendDays: ['saturday'],
    schoolDayIndices: [0, 1, 2, 3, 4, 5],
  }),
}))

vi.mock('@/utils/localeDefaults', () => ({
  dayToIndex: (d: string) => ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(d),
}))

vi.mock('@edforge/date-utils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  adToBS: () => '2083/01/01',
  BS_MONTH_NAMES_EN: [
    'Baishakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin',
    'Kartik','Mangsir','Poush','Magh','Falgun','Chaitra',
  ],
}))

vi.mock('@/components/calendar/event-types', () => ({
  EVENT_TYPE_COLORS: {},
  OPERATOR_SELECTABLE_TYPES: [],
  INSTRUCTIONAL_TYPES: [],
  DAY_TYPE_LEGEND_CHIPS: [],
}))

vi.mock('@/components/calendar/BlocksPanel', () => ({
  BlocksPanel: () => null,
}))

vi.mock('@/components/calendar/single-day-curated-options', () => ({
  CURATED_OPTIONS_FOR_DROPDOWN: [],
  decodeCalendarEvent: () => null,
  encodeCuratedOption: () => null,
  getCuratedMeta: () => null,
}))

const mockToastError = vi.fn()
const mockToastSuccess = vi.fn()

vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => mockToastSuccess(...a),
    error: (...a: unknown[]) => mockToastError(...a),
  },
}))

import { SchoolYearSetup } from '../SchoolYearSetup'

// ----------------------------------------------------------------------------
// Test harness
// ----------------------------------------------------------------------------

const ADMIN = { id: 'u-admin', email: 'admin@school.example', name: 'Admin', globalRole: 'TenantAdmin' as const, tenantId: 't-1', assignments: {} }

function renderTab(seededYears: unknown[], calendarSystem: 'gregorian' | 'bikram_sambat' = 'gregorian', step = 'dates') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  // Pre-populate the AY cache so the wizard renders the test data
  // immediately (no async race against the mocked fetch).
  queryClient.setQueryData(['academicYears', 'school-1'], seededYears)
  // Also stub the fetcher so any refetch lands real data, not undefined
  // (React Query warns on undefined query results).
  mockGetAcademicYears.mockResolvedValue(seededYears)
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user: ADMIN, activeSchoolId: 'school-1' }}>
      <SchoolYearSetup
        schoolId="school-1"
        step={step}
        school={{
          id: 'school-1',
          tenantId: 't-1',
          name: 'Test School',
          code: 'TS',
          status: 'active',
          isActive: true,
          calendarSystem,
        }}
      />
      </ABACContext.Provider>
    </QueryClientProvider>
  )
  // The page opens on the first step that isn't done; the step under test
  // comes in as the URL's `?step=` instead (dates | terms | holidays | day).
  return utils
}

function ay(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'year-1',
    yearId: 'year-1',
    tenantId: 't-1',
    schoolId: 'school-1',
    name: 'AY 2026',
    startDate: '2026-08-15',
    endDate: '2027-06-15',
    status: 'active',
    isCurrent: true,
    isLocked: true,
    terms: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  mockBellSchedulesRef.items = []
  mockSessionsRef.items = []
  mockLocaleRef.isNepal = false
})

// ----------------------------------------------------------------------------
// Tests
// ----------------------------------------------------------------------------

describe('School year steps — year dates', () => {
  it('shows a Bikram Sambat school its years in BS with the Gregorian range second', () => {
    const { getByText } = renderTab([ay({ startDate: '2026-04-14', endDate: '2027-04-13' })], 'bikram_sambat')
    expect(getByText('1 Baishakh 2083 – 30 Chaitra 2083')).toBeTruthy()
    expect(getByText('· Apr 14, 2026 – Apr 13, 2027')).toBeTruthy()
  })

  it('shows a Gregorian school its years in AD only', () => {
    const { getByText } = renderTab([ay()])
    expect(getByText('Aug 15, 2026 – Jun 15, 2027')).toBeTruthy()
  })
})

describe('School year steps — calendar generator (#752 CAL-8)', () => {
  const originalTz = process.env.TZ
  afterEach(() => {
    process.env.TZ = originalTz
  })

  it.each(['America/Chicago', 'Asia/Kathmandu'])('previews and confirms the year as Apr 14 – Apr 13 with the browser in %s', (zone) => {
    process.env.TZ = zone
    const { getAllByRole, getAllByText } = renderTab([ay({ startDate: '2026-04-14', endDate: '2027-04-13', status: 'planned' })], 'gregorian', 'holidays')
    fireEvent.click(getAllByRole('button', { name: 'Generate Calendar' })[0])
    expect(getAllByText('Apr 14, 2026')).toHaveLength(1)
    expect(getAllByText('Apr 13, 2027')).toHaveLength(1)
    const buttons = getAllByRole('button', { name: 'Generate Calendar' })
    fireEvent.click(buttons[buttons.length - 1])
    expect(getAllByText('Apr 14, 2026')).toHaveLength(2)
    expect(getAllByText('Apr 13, 2027')).toHaveLength(2)
  })
})

describe('School year steps — terms list', () => {
  const term = {
    academicSessionId: 'sess-1', schoolId: 'school-1', academicYearId: 'year-1', sessionName: 'First Term',
    beginDate: '2026-04-14', endDate: '2026-07-13', termDescriptor: 'first_quarter',
  }

  it('shows a Bikram Sambat school its terms in BS with a readable term type', () => {
    mockSessionsRef.items = [term]
    const { getByText, queryByText, container } = renderTab([ay({ startDate: '2026-04-14', endDate: '2027-04-13' })], 'bikram_sambat', 'terms')

    expect(getByText('1 Baishakh 2083 – 29 Ashadh 2083')).toBeTruthy()
    expect(getByText('First Quarter')).toBeTruthy()
    expect(queryByText('first_quarter')).toBeNull()
    expect(queryByText('4/14/2026 – 7/13/2026')).toBeNull()
    expect(container.textContent).not.toMatch(/Ed-Fi|GradingPeriodDescriptor/)
  })

  it('shows a Gregorian school its terms in AD', () => {
    mockSessionsRef.items = [term]
    const { getByText } = renderTab([ay()], 'gregorian', 'terms')

    expect(getByText('Apr 14, 2026 – Jul 13, 2026')).toBeTruthy()
  })
})

describe('School year steps — drift callout', () => {
  it('renders the drift callout when an AY is active but no AY is current', () => {
    const { getByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2026', status: 'active', isCurrent: false }),
    ])
    expect(
      getByText(/"AY 2026" is active but no year is designated as current/i),
    ).toBeInTheDocument()
  })

  it('does NOT render the drift callout when a designated current AY exists', () => {
    const { queryByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2026', status: 'active', isCurrent: true }),
    ])
    expect(
      queryByText(/is active but no year is designated as current/i),
    ).toBeNull()
  })
})

describe('School year steps — per-AY pills', () => {
  it('renders the "Current" pill on the designated current AY', () => {
    const { getAllByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2026', status: 'active', isCurrent: true }),
    ])
    expect(getAllByText('Current').length).toBeGreaterThanOrEqual(1)
  })

  it('renders the "Not current" pill on an active-but-undesignated AY', () => {
    const { getAllByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2026', status: 'active', isCurrent: false }),
    ])
    expect(getAllByText('Not current').length).toBeGreaterThanOrEqual(1)
  })

  it('does NOT render the "Not current" pill on a planning AY', () => {
    const { queryByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2026', status: 'planning', isCurrent: false }),
    ])
    expect(queryByText('Not current')).toBeNull()
  })
})

describe('School year steps — Set-as-Current button', () => {
  it('renders the button on a planning AY when no AY is current', () => {
    const { getAllByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2027', status: 'planning', isCurrent: false }),
    ])
    expect(getAllByText('Set as Current').length).toBeGreaterThanOrEqual(1)
  })

  it('does NOT render the button on the AY already current', () => {
    const { queryByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2026', status: 'active', isCurrent: true }),
    ])
    expect(queryByText('Set as Current')).toBeNull()
  })

  it('does NOT render the button on a completed AY', () => {
    const { queryByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2023', status: 'completed', isCurrent: false }),
    ])
    expect(queryByText('Set as Current')).toBeNull()
  })

  it('fires setCurrentAcademicYear with the correct yearId on confirm', async () => {
    mockSetCurrentAcademicYear.mockResolvedValue(
      ay({ yearId: 'a', name: 'AY 2026', status: 'active', isCurrent: true }),
    )
    const { getAllByText } = renderTab([
      ay({ yearId: 'a', name: 'AY 2026', status: 'active', isCurrent: false }),
    ])
    // Drift callout renders one button; the row may render another. Click the
    // first occurrence and assert the mutation argument carries the yearId.
    const buttons = getAllByText('Set as Current')
    fireEvent.click(buttons[0])
    expect(window.confirm).toHaveBeenCalled()
    await waitFor(() =>
      expect(mockSetCurrentAcademicYear).toHaveBeenCalledWith('school-1', 'a'),
    )
  })

  it('does NOT fire the mutation when the operator cancels confirm', () => {
    ;(window.confirm as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce(false)
    const { getAllByText } = renderTab([
      ay({ yearId: 'b', name: 'AY 2027', status: 'planning', isCurrent: false }),
    ])
    fireEvent.click(getAllByText('Set as Current')[0])
    expect(mockSetCurrentAcademicYear).not.toHaveBeenCalled()
  })
})

// Defense-in-depth tests for the review findings on PR #101. These cover
// runtime edge cases that the happy-path tests above don't exercise but
// that operators would see if anything ever goes wrong (silent failures
// are the worst UX).
describe('School year steps — defensive error handling (PR #101 review)', () => {
  it('surfaces a toast.error when an AY without yearId/id is clicked (Finding 2)', () => {
    // Seed a year that is missing BOTH yearId and id. Can't happen with
    // the current API, but we want the operator to see a clear error
    // rather than a silently-broken button if it ever does.
    const { getAllByText } = renderTab([
      ay({ yearId: undefined, id: undefined, name: 'AY broken', status: 'planning', isCurrent: false }),
    ])
    fireEvent.click(getAllByText('Set as Current')[0])
    expect(mockToastError).toHaveBeenCalledWith(
      expect.stringContaining('missing yearId'),
    )
    expect(mockSetCurrentAcademicYear).not.toHaveBeenCalled()
  })
})

// ============================================================================
// C.5 — placeholder chip on a single-period default bell-schedule
// ============================================================================
describe('School year steps — C.5 placeholder chip', () => {
  function renderBellStep() {
    return renderTab([ay()], 'gregorian', 'day')
  }

  it('renders the yellow Placeholder chip when the default bell-schedule has periodCount <= 1', () => {
    mockBellSchedulesRef.items = [
      {
        bellScheduleId: 'bs-1',
        bellScheduleName: 'Regular Day',
        isDefault: true,
        periodCount: 1,
        classPeriods: [
          { classPeriodName: 'Whole Day', periodNumber: 1, periodType: 'instructional', startTime: '08:00', endTime: '15:00', durationMinutes: 420, isAcademic: true },
        ],
      },
    ]
    const { getByTestId } = renderBellStep()
    expect(getByTestId('bell-schedule-placeholder-chip').textContent).toMatch(/Placeholder/)
  })

  it('does NOT render the chip when the default bell-schedule has periodCount > 1', () => {
    mockBellSchedulesRef.items = [
      {
        bellScheduleId: 'bs-2',
        bellScheduleName: 'Nepal Standard',
        isDefault: true,
        periodCount: 8,
        classPeriods: Array.from({ length: 8 }, (_, i) => ({
          classPeriodName: `Period ${i + 1}`,
          periodNumber: i + 1,
          periodType: 'instructional',
          startTime: '10:00',
          endTime: '10:45',
          durationMinutes: 45,
          isAcademic: true,
        })),
      },
    ]
    const { queryByTestId } = renderBellStep()
    expect(queryByTestId('bell-schedule-placeholder-chip')).toBeNull()
  })

  it('does NOT render the chip on a non-default schedule even if it has only one period', () => {
    mockBellSchedulesRef.items = [
      {
        bellScheduleId: 'bs-3',
        bellScheduleName: 'Half Day',
        isDefault: false,
        periodCount: 1,
        classPeriods: [
          { classPeriodName: 'AM', periodNumber: 1, periodType: 'instructional', startTime: '08:00', endTime: '12:00', durationMinutes: 240, isAcademic: true },
        ],
      },
    ]
    const { queryByTestId } = renderBellStep()
    expect(queryByTestId('bell-schedule-placeholder-chip')).toBeNull()
  })
})

// ============================================================================
// P1 — Set-as-default action + no-usable-default banner
// ============================================================================
describe('School year steps — P1 default management', () => {
  function renderBellStep() {
    return renderTab([ay()], 'gregorian', 'day')
  }

  it('renders the no-usable-default banner when schedules exist but none is a real default', () => {
    mockBellSchedulesRef.items = [
      // The exact Saraswati prod shape: a multi-period non-default + a placeholder default.
      { bellScheduleId: 'f443c546', bellScheduleName: 'Nepal Standard', isDefault: false, periodCount: 9 },
      { bellScheduleId: '36552907', bellScheduleName: 'Regular Day', isDefault: true, periodCount: 1 },
    ]
    const { getByTestId } = renderBellStep()
    expect(getByTestId('bell-schedule-no-default-banner').textContent).toMatch(/No usable default/)
  })

  it('hides the banner once a real default exists', () => {
    mockBellSchedulesRef.items = [
      { bellScheduleId: 'bs-good', bellScheduleName: 'Nepal Standard', isDefault: true, periodCount: 9 },
    ]
    const { queryByTestId } = renderBellStep()
    expect(queryByTestId('bell-schedule-no-default-banner')).toBeNull()
  })

  it('shows "Set as default" only on non-default rows with periodCount > 1', () => {
    mockBellSchedulesRef.items = [
      { bellScheduleId: 'bs-good', bellScheduleName: 'Nepal Standard', isDefault: false, periodCount: 9 },
      { bellScheduleId: 'bs-default', bellScheduleName: 'Other Default', isDefault: true, periodCount: 8 },
      { bellScheduleId: 'bs-placeholder', bellScheduleName: 'Single', isDefault: false, periodCount: 1 },
    ]
    const { getAllByTestId } = renderBellStep()
    const buttons = getAllByTestId('bell-schedule-set-default-button')
    expect(buttons).toHaveLength(1)
  })

  it('clicking "Set as default" fires the mutation with that schedule id', () => {
    mockBellSchedulesRef.items = [
      { bellScheduleId: 'f443c546', bellScheduleName: 'Nepal Standard', isDefault: false, periodCount: 9 },
      { bellScheduleId: '36552907', bellScheduleName: 'Regular Day', isDefault: true, periodCount: 1 },
    ]
    const { getByTestId } = renderBellStep()
    fireEvent.click(getByTestId('bell-schedule-set-default-button'))
    expect(mockSetDefaultBellMutate).toHaveBeenCalledTimes(1)
    expect(mockSetDefaultBellMutate).toHaveBeenCalledWith('f443c546')
  })
})

// ============================================================================
// Templates come from the server's archetype presets
// ============================================================================
describe('School year steps — bell-schedule presets', () => {
  function renderBellStep() {
    // Empty bell-schedules → setup mode → the template gallery is expanded.
    return renderTab([ay()], 'gregorian', 'day')
  }

  it('offers the standard day and exam day presets with no country-specific names', () => {
    const { getByText, queryByText } = renderBellStep()
    expect(getByText('Standard school day')).toBeTruthy()
    expect(getByText('Exam day')).toBeTruthy()
    expect(queryByText(/PABSON|Nepal|\(US\)/)).toBeNull()
  })

  it('applies the standard day as the default when the school has no real default', () => {
    const { getAllByText } = renderBellStep()
    fireEvent.click(getAllByText('Apply template')[0])
    expect(mockApplyPresetMutate).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'academic', isDefault: true }),
      expect.anything(),
    )
  })
})
