/**
 * Add staff wizard (/people/staff/new), S-1..S-4:
 * - US-only reporting fields show only for an archetype that uses them (none in V1).
 * - Hire and begin dates use the school's calendar picker; the review shows the formatted date.
 * - The school list offers each school once; the review names the school.
 * - Selects are named by their labels.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { WizardProvider, type WizardStepProps } from '@edforge/wizard'
import type * as DateUtils from '@edforge/date-utils'

const h = vi.hoisted(() => ({ apiGet: vi.fn(), archetype: null as string | null }))

vi.mock('../../../../../lib/api', () => ({ apiGet: (...a: unknown[]) => h.apiGet(...a), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('@edforge/forms', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useTenantContext: () => ({ archetype: h.archetype, country: 'NPL' }),
}))
vi.mock('@edforge/date-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof DateUtils>()
  return {
    ...actual,
    useSchoolDate: () => ({
      today: '2026-11-24',
      calendar: 'bikram_sambat',
      format: (value: string) => actual.formatSchoolDate(value, 'medium', { calendar: 'bikram_sambat', language: 'en' }),
    }),
  }
})
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))
vi.mock('framer-motion', () => {
  const motion = new Proxy({}, {
    get: (_t, tag: string) => {
      const Tag = tag as unknown as React.ElementType
      return ({ children, initial: _i, animate: _a, exit: _e, transition: _tr, ...props }: { children?: ReactNode; [k: string]: unknown }) => <Tag {...props}>{children}</Tag>
    },
  })
  return { motion, AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</> }
})

import { PersonalInfoStep } from '../PersonalInfoStep'
import { EmploymentStep } from '../EmploymentStep'
import { AssignmentStep } from '../AssignmentStep'
import { ReviewStep } from '../ReviewStep'

const SCHOOL = { schoolId: 'school-1', name: 'Test School', schoolCode: 'TS' }

function renderStep(Step: (p: WizardStepProps) => ReactNode, data: Record<string, unknown>) {
  const props = { data, updateData: vi.fn(), errors: {}, clearError: vi.fn() } as unknown as WizardStepProps
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <WizardProvider steps={[]} onSubmit={async () => {}}>
        <Step {...props} />
      </WizardProvider>
    </QueryClientProvider>,
  )
  return props
}

beforeEach(() => {
  h.archetype = 'PABSON'
  h.apiGet.mockReset()
  h.apiGet.mockImplementation((url: string) => {
    if (url === '/schools') return Promise.resolve({ items: [SCHOOL, SCHOOL] })
    return Promise.resolve({ items: [] })
  })
})

describe('US-only reporting fields', () => {
  it.each(['PABSON', 'GENERIC', null])('are hidden for %s', (archetype) => {
    h.archetype = archetype
    renderStep(PersonalInfoStep, { firstName: '', lastSurname: '' })
    expect(screen.queryByText('fields.hispanicLatinoEthnicity')).toBeNull()
    cleanupAndRender(EmploymentStep, { role: 'teacher' })
    expect(screen.queryByText('wizard.employment.highlyQualifiedTeacher')).toBeNull()
  })

  it('show for an archetype that reports them', () => {
    h.archetype = 'NAIS_US'
    renderStep(PersonalInfoStep, { firstName: '', lastSurname: '' })
    expect(screen.getByText('fields.hispanicLatinoEthnicity')).toBeInTheDocument()
    cleanupAndRender(EmploymentStep, { role: 'teacher' })
    expect(screen.getByText('wizard.employment.highlyQualifiedTeacher')).toBeInTheDocument()
  })
})

function cleanupAndRender(Step: (p: WizardStepProps) => ReactNode, data: Record<string, unknown>) {
  cleanup()
  return renderStep(Step, data)
}

describe('dates', () => {
  it('picks the hire date in the school calendar, not a browser date input', () => {
    renderStep(EmploymentStep, { role: 'teacher', hireDate: '2026-11-24' })
    expect(document.querySelector('input[type="date"]')).toBeNull()
    expect(screen.getByText(/Mangsir 2083/)).toBeInTheDocument()
  })

  it('picks the begin date in the school calendar too', async () => {
    renderStep(AssignmentStep, { hireDate: '2026-11-24', primarySchoolId: 'school-1' })
    await waitFor(() => expect(h.apiGet).toHaveBeenCalledWith('/schools'))
    expect(document.querySelector('input[type="date"]')).toBeNull()
    expect(screen.getByText(/Mangsir 2083/)).toBeInTheDocument()
  })

  it('the review shows the formatted hire date and the school by name', async () => {
    renderStep(ReviewStep, { firstName: 'Asha', lastSurname: 'Rai', role: 'teacher', hireDate: '2026-11-24', primarySchoolId: 'school-1' })
    expect(await screen.findByText('Test School')).toBeInTheDocument()
    expect(screen.getAllByText(/Mangsir 2083/).length).toBeGreaterThan(0)
    expect(screen.queryByText('2026-11-24')).toBeNull()
    expect(screen.queryByText('wizard.review.assigned')).toBeNull()
    expect(screen.queryByText('fields.hispanicLatino')).toBeNull()
  })
})

describe('school and role pickers', () => {
  it('offers each school once and names every select by its label', async () => {
    renderStep(AssignmentStep, { hireDate: '2026-11-24', primarySchoolId: 'school-1', role: 'teacher' })
    const school = () => screen.getByRole('button', { name: /fields\.primarySchool/ })
    await waitFor(() => expect(school()).toHaveTextContent('Test School'))
    expect(screen.getByRole('button', { name: /wizard\.assignment\.roleAtSchool/ })).toBeInTheDocument()
    school().click()
    expect(await screen.findAllByRole('option', { name: 'Test School' })).toHaveLength(1)
  })

  it('names the role select on the employment step', () => {
    renderStep(EmploymentStep, { role: 'teacher' })
    expect(screen.getByRole('button', { name: /fields\.role/ })).toBeInTheDocument()
  })
})
