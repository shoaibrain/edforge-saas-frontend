/**
 * Tests for GradeLevelsTab (P2 of the Saraswati grade-levels unblock).
 *
 * Coverage:
 *  1. Renders all 20 catalog codes in 4 bands and preselects from
 *     `school.enabledGradeLevels`.
 *  2. Save calls `tenantService.patchSchoolGradeLevels` with codes in
 *     canonical catalog order (NOT click order) — keeps DDB and UI stable
 *     across refetches.
 *  3. Empty-selection rejection: clicking Save with zero codes toasts an
 *     error and does NOT call the service.
 *  4. ABAC: when caller lacks `gradelevels:edit`, every checkbox is disabled
 *     and the Save button is disabled regardless of dirty state.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { School, UserIdentity } from '@edforge/types'
import { ABACContext } from '@edforge/abac'
import { GRADE_LEVEL_OPTIONS } from '@aibrains/shared-types'

// Toast: capture calls without hitting sonner internals.
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

// Service: the route-shape test already pins the wire format; here we
// just need a spy.
vi.mock('@/services/tenant.service', () => ({
  tenantService: {
    patchSchoolGradeLevels: vi.fn(),
  },
}))

const i18nState = { language: 'en' }

vi.mock('@edforge/i18n', async () => {
  const en = (
    await import('../../../../../../../packages/i18n/src/locales/en/settings.json')
  ).default as Record<string, unknown>
  const resolve = (key: string): unknown =>
    key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), en)
  return {
    useTranslation: () => ({
      t: (key: string, params?: Record<string, unknown>) => {
        const v = resolve(key)
        if (typeof v !== 'string') return key
        return params ? v.replace(/\{\{(\w+)\}\}/g, (_, k) => String(params[k] ?? '')) : v
      },
      i18n: i18nState,
    }),
  }
})

import GradeLevelsTab from '../GradeLevelsTab'
import { tenantService } from '@/services/tenant.service'
import { toast } from 'sonner'

const SCHOOL_ID = 'school-abc'

const PRINCIPAL_USER: UserIdentity = {
  id: 'u-principal',
  email: 'principal@example.test',
  name: 'Pat Principal',
  globalRole: 'StandardUser',
  tenantId: 'tenant-1',
  assignments: { [SCHOOL_ID]: 'Principal' },
}

const TEACHER_USER: UserIdentity = {
  id: 'u-teacher',
  email: 'teach@example.test',
  name: 'Terri Teacher',
  globalRole: 'StandardUser',
  tenantId: 'tenant-1',
  assignments: { [SCHOOL_ID]: 'Teacher' },
}

function makeSchool(overrides: Partial<School> = {}): School {
  return {
    id: SCHOOL_ID,
    tenantId: 'tenant-1',
    name: 'Test School',
    code: 'TEST',
    status: 'active',
    isActive: true,
    enabledGradeLevels: ['1', '2', '3'],
    ...overrides,
  }
}

function renderWithProviders(ui: ReactNode, user: UserIdentity) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL_ID }}>
        {ui}
      </ABACContext.Provider>
    </QueryClientProvider>
  )
}

describe('GradeLevelsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    i18nState.language = 'en'
  })

  it('renders 20 catalog codes and preselects from school.enabledGradeLevels', () => {
    renderWithProviders(
      <GradeLevelsTab schoolId={SCHOOL_ID} school={makeSchool({ enabledGradeLevels: ['PG', '1'] })} />,
      PRINCIPAL_USER
    )

    // Bands appear
    expect(screen.getByText('Early Childhood')).toBeInTheDocument()
    expect(screen.getByText('Primary')).toBeInTheDocument()
    expect(screen.getByText('Middle')).toBeInTheDocument()
    expect(screen.getByText('High / Secondary')).toBeInTheDocument()

    // 20 checkboxes total
    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(20)

    // PG + Grade 1 preselected
    expect((screen.getByLabelText('Playgroup') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Grade 1') as HTMLInputElement).checked).toBe(true)

    // Grade 2 not selected (school.enabledGradeLevels = ['PG','1'])
    expect((screen.getByLabelText('Grade 2') as HTMLInputElement).checked).toBe(false)
  })

  it('Save sends codes in canonical catalog order regardless of click order', async () => {
    ;(tenantService.patchSchoolGradeLevels as unknown as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(makeSchool({ enabledGradeLevels: ['NUR', 'LKG', 'UKG', '1'] }))

    renderWithProviders(
      <GradeLevelsTab schoolId={SCHOOL_ID} school={makeSchool({ enabledGradeLevels: ['1'] })} />,
      PRINCIPAL_USER
    )

    // Click in deliberately scrambled order
    fireEvent.click(screen.getByLabelText('Upper KG (UKG)'))
    fireEvent.click(screen.getByLabelText('Nursery'))
    fireEvent.click(screen.getByLabelText('Lower KG (LKG)'))

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() => {
      expect(tenantService.patchSchoolGradeLevels).toHaveBeenCalledTimes(1)
    })
    expect(tenantService.patchSchoolGradeLevels).toHaveBeenCalledWith(SCHOOL_ID, {
      enabledGradeLevels: ['NUR', 'LKG', 'UKG', '1'],
    })
  })

  it('rejects empty selection without hitting the service', () => {
    renderWithProviders(
      <GradeLevelsTab schoolId={SCHOOL_ID} school={makeSchool({ enabledGradeLevels: ['1'] })} />,
      PRINCIPAL_USER
    )

    fireEvent.click(screen.getByLabelText('Grade 1'))
    const saveBtn = screen.getByRole('button', { name: /save changes/i }) as HTMLButtonElement

    expect(saveBtn.disabled).toBe(true)
    expect(tenantService.patchSchoolGradeLevels).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('disables every checkbox + Save when caller lacks gradelevels:edit', () => {
    renderWithProviders(
      <GradeLevelsTab schoolId={SCHOOL_ID} school={makeSchool({ enabledGradeLevels: ['PG', '1'] })} />,
      TEACHER_USER
    )

    const readOnlyBanner = screen.getByText(/view but not change/i)
    expect(readOnlyBanner).toBeInTheDocument()

    for (const cb of screen.getAllByRole('checkbox') as HTMLInputElement[]) {
      expect(cb.disabled).toBe(true)
    }

    const saveBtn = screen.getByRole('button', { name: /save changes/i }) as HTMLButtonElement
    expect(saveBtn.disabled).toBe(true)
  })

  it('shows the reporting descriptor by its display name, never the raw enum', () => {
    const { container } = renderWithProviders(
      <GradeLevelsTab schoolId={SCHOOL_ID} school={makeSchool({ enabledGradeLevels: [] })} />,
      PRINCIPAL_USER
    )

    const pgRow = screen.getByLabelText('Playgroup').closest('label') as HTMLElement
    expect(within(pgRow).getByText(/Early Childhood Development/)).toBeInTheDocument()

    const lkgRow = screen.getByLabelText('Lower KG (LKG)').closest('label') as HTMLElement
    expect(within(lkgRow).getByText(/Pre-Primary Class/)).toBeInTheDocument()

    const text = container.textContent ?? ''
    expect(text).not.toMatch(/EarlyChildhoodDevelopment|PrePrimaryClass|FirstGrade/)
    expect(container.querySelector('.uppercase')).toBeNull()
  })

  it('uses generic reporting copy with no archetype terms', () => {
    const { container } = renderWithProviders(
      <GradeLevelsTab schoolId={SCHOOL_ID} school={makeSchool()} />,
      PRINCIPAL_USER
    )

    expect(screen.getByText(/how each code is reported/i)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/IEMIS|Ed-Fi/)
  })

  it('shows Nepali descriptor names when the language is Nepali', () => {
    i18nState.language = 'ne'
    renderWithProviders(
      <GradeLevelsTab schoolId={SCHOOL_ID} school={makeSchool({ enabledGradeLevels: [] })} />,
      PRINCIPAL_USER
    )

    const pgRow = screen.getByLabelText('Playgroup').closest('label') as HTMLElement
    expect(within(pgRow).getByText(/प्रारम्भिक बाल शिक्षा/)).toBeInTheDocument()
  })

  /**
   * Guard against catalog/BANDS drift. If a future shared-types release adds
   * a new code to GRADE_LEVEL_OPTIONS, the UI grouping in BANDS must be
   * updated too — otherwise the code is silently invisible: an operator
   * can't toggle it, and any pre-existing enabledGradeLevels containing it
   * stays unchanged but unrenderable. Reverse direction guards the opposite
   * mistake (a code in BANDS that isn't a real catalog value).
   */
  it('every catalog code is rendered in exactly one band (no UI/catalog drift)', () => {
    renderWithProviders(
      <GradeLevelsTab
        schoolId={SCHOOL_ID}
        school={makeSchool({ enabledGradeLevels: [] })}
      />,
      PRINCIPAL_USER
    )

    // Sanity: 20 checkboxes rendered (one per catalog code) — same shape the
    // first test asserts but with a clearer failure message for the drift case.
    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(GRADE_LEVEL_OPTIONS.length)

    for (const option of GRADE_LEVEL_OPTIONS) {
      expect(
        screen.queryByLabelText(option.label),
        `Catalog code "${option.value}" (${option.label}) is in GRADE_LEVEL_OPTIONS but missing from BANDS in GradeLevelsTab.tsx — add it to the correct band or this code is invisible to operators.`
      ).toBeInTheDocument()
    }
  })
})
