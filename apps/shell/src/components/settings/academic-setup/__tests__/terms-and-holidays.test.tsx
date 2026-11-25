/**
 * Terms, grading periods and holidays (Settings → school → Academic setup),
 * mocked at the apiGet/apiPost/apiPatch/apiPut/apiDelete boundary.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'
import type { AcademicSessionResponseDto } from '@aibrains/shared-types'

vi.mock('@/lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@/lib/shell-context', () => ({
  useTenant: () => ({ archetype: 'PABSON', country: 'NPL' }),
}))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/lib/api'
import { getGradingPeriods, type GradingPeriod } from '@/services/tenant.service'
import { TermActions } from '../TermActions'
import { UnpairedGradingPeriods } from '../UnpairedGradingPeriods'
import { HolidaysPanel } from '../HolidaysPanel'

const SCHOOL = 'school-hill'
const YEAR = 'year-2083'
const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const quiet = { meta: { gracefulDegradation: true } }

const SESSION: AcademicSessionResponseDto = {
  academicSessionId: 'sess-1', schoolId: SCHOOL, academicYearId: YEAR, sessionName: 'First Term',
  beginDate: '2026-04-14', endDate: '2026-07-15', totalInstructionalDays: 0, termDescriptor: 'first_quarter',
  createdAt: '2026-04-01T00:00:00.000Z', updatedAt: '2026-04-01T00:00:00.000Z',
}

const GP: GradingPeriod = {
  id: 'gp-1', yearId: YEAR, schoolId: SCHOOL, name: 'First Term', termType: 'quarter', sequence: 1,
  startDate: '2026-04-14', endDate: '2026-07-15', isActive: true, academicSessionId: 'sess-1', createdAt: '', updatedAt: '',
}

function refusal() {
  return Object.assign(new Error('Forbidden'), {
    response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Forbidden resource' } },
  })
}

function wrap(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>)
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('grading period mapping', () => {
  it('keeps the term a grading period belongs to', async () => {
    mock(apiGet).mockResolvedValue({ items: [{ termId: 'gp-1', name: 'First Term', academicSessionId: 'sess-1' }], hasMore: false })
    const [period] = await getGradingPeriods(SCHOOL, YEAR)
    expect(period.academicSessionId).toBe('sess-1')
  })

  it('leaves out removed grading periods', async () => {
    mock(apiGet).mockResolvedValue({
      items: [
        { termId: 'gp-1', name: 'First Term', isActive: true },
        { termId: 'gp-2', name: 'Removed term', isActive: false },
        { termId: 'gp-3', name: 'Second Term' },
      ],
      hasMore: false,
    })
    const periods = await getGradingPeriods(SCHOOL, YEAR)
    expect(periods.map(p => p.name)).toEqual(['First Term', 'Second Term'])
  })
})

describe('TermActions', () => {
  const actions = () => wrap(
    <TermActions schoolId={SCHOOL} yearId={YEAR} session={SESSION} gradingPeriod={GP} calendarSystem="gregorian" canEdit canDelete />,
  )

  it('renames a term and its grading period together', async () => {
    mock(apiPatch).mockResolvedValue(SESSION)
    mock(apiPut).mockResolvedValue({ termId: 'gp-1' })
    actions()

    fireEvent.click(screen.getByRole('button', { name: 'Edit First Term' }))
    fireEvent.change(screen.getByDisplayValue('First Term'), { target: { value: 'Term One' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPut).toHaveBeenCalled())
    expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/academic-sessions/sess-1`, { sessionName: 'Term One' }, quiet)
    expect(apiPut).toHaveBeenCalledWith(`/schools/${SCHOOL}/academic-years/${YEAR}/grading-periods/gp-1`, { name: 'Term One' }, quiet)
    expect(toast.success).toHaveBeenCalledWith('Term saved')
  })

  it('moves the dates of both when the term dates change', async () => {
    mock(apiPatch).mockResolvedValue(SESSION)
    mock(apiPut).mockResolvedValue({ termId: 'gp-1' })
    const { baseElement } = actions()

    fireEvent.click(screen.getByRole('button', { name: 'Edit First Term' }))
    const [, end] = Array.from(baseElement.querySelectorAll('input[type="date"]'))
    fireEvent.change(end, { target: { value: '2026-07-20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPut).toHaveBeenCalledWith(
      `/schools/${SCHOOL}/academic-years/${YEAR}/grading-periods/gp-1`, { endDate: '2026-07-20' }, quiet,
    ))
    expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/academic-sessions/sess-1`, { endDate: '2026-07-20' }, quiet)
  })

  it('deletes a term after a confirm and retires its grading period', async () => {
    mock(apiDelete).mockResolvedValue(undefined)
    mock(apiPut).mockResolvedValue({ termId: 'gp-1' })
    actions()

    fireEvent.click(screen.getByRole('button', { name: 'Delete First Term' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/This can't be undone/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(apiPut).toHaveBeenCalledWith(
      `/schools/${SCHOOL}/academic-years/${YEAR}/grading-periods/gp-1`, { isActive: false }, quiet,
    ))
    expect(apiDelete).toHaveBeenCalledWith(`/schools/${SCHOOL}/academic-sessions/sess-1`, quiet)
  })

  it('shows a role message when the edit is refused', async () => {
    mock(apiPatch).mockRejectedValue(refusal())
    actions()

    fireEvent.click(screen.getByRole('button', { name: 'Edit First Term' }))
    fireEvent.change(screen.getByDisplayValue('First Term'), { target: { value: 'Term One' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your role can't make this change."))
    expect(apiPut).not.toHaveBeenCalled()
  })

  it('offers nothing to a role that cannot edit or delete', () => {
    wrap(<TermActions schoolId={SCHOOL} yearId={YEAR} session={SESSION} gradingPeriod={GP} calendarSystem="gregorian" canEdit={false} canDelete={false} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('UnpairedGradingPeriods', () => {
  it('removes a leftover grading period after a confirm', async () => {
    mock(apiPut).mockResolvedValue({ termId: 'gp-9' })
    wrap(
      <UnpairedGradingPeriods
        schoolId={SCHOOL}
        yearId={YEAR}
        periods={[{ ...GP, id: 'gp-9', name: 'Smoke term', academicSessionId: undefined }]}
        calendarSystem="gregorian"
        canRemove
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Remove Smoke term' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText("Remove Smoke term from this year's terms?")).toBeInTheDocument()
    expect(within(dialog).queryByText(/can't be undone/)).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))

    await waitFor(() => expect(apiPut).toHaveBeenCalledWith(
      `/schools/${SCHOOL}/academic-years/${YEAR}/grading-periods/gp-9`, { isActive: false }, quiet,
    ))
  })
})

describe('HolidaysPanel', () => {
  const HOLIDAYS = [
    { holidayId: 'h1', yearId: YEAR, schoolId: SCHOOL, name: 'New Year', date: '2026-04-14', holidayType: 'federal', affectsStudents: true, affectsStaff: true, createdAt: '' },
  ]
  const SEED = {
    appliedFallback: 'exact',
    seed: {
      archetype: 'PABSON', region: 'NPL', academicYearLabel: '2083', bsYear: 2083, generatedFrom: '', notes: '',
      totals: { blocks: 1, singleDay: 2, blockDays: 3 },
      singleDay: [
        { date: '2026-04-14', name: 'New Year', category: 'national', source: '', eventType: 'holiday' },
        { date: '2026-05-01', name: 'Labour Day', category: 'national', source: '', eventType: 'holiday' },
      ],
      blocks: [{ startDate: '2026-10-01', endDate: '2026-10-03', name: 'Festival break', category: 'religious', source: '', eventType: 'break' }],
    },
  }

  function serve({ refused = false } = {}) {
    mock(apiGet).mockImplementation((url: string) => {
      if (url === `/schools/${SCHOOL}/academic-years/${YEAR}/holidays`) return refused ? Promise.reject(refusal()) : Promise.resolve({ items: HOLIDAYS, hasMore: false })
      if (url === '/holiday-seeds') return Promise.resolve(SEED)
      return Promise.reject(new Error(`unexpected GET ${url}`))
    })
  }

  const panel = () => wrap(
    <HolidaysPanel schoolId={SCHOOL} yearId={YEAR} yearStart="2026-04-14" yearEnd="2027-04-13" calendarSystem="gregorian" canCreate canDelete />,
  )

  it('adds a holiday', async () => {
    serve()
    mock(apiPost).mockResolvedValue({})
    const { baseElement } = panel()

    fireEvent.click(await screen.findByRole('button', { name: 'Add holiday' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/Name/), { target: { value: 'Founders Day' } })
    fireEvent.change(baseElement.querySelectorAll('input[type="date"]')[0], { target: { value: '2026-06-01' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add holiday' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(
      `/schools/${SCHOOL}/academic-years/${YEAR}/holidays`,
      { name: 'Founders Day', date: '2026-06-01', endDate: undefined, holidayType: 'school' },
      quiet,
    ))
  })

  it('refuses a second holiday on a date that already has one', async () => {
    serve()
    const { baseElement } = panel()

    fireEvent.click(await screen.findByRole('button', { name: 'Add holiday' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/Name/), { target: { value: 'Duplicate' } })
    fireEvent.change(baseElement.querySelectorAll('input[type="date"]')[0], { target: { value: '2026-04-14' } })

    expect(within(dialog).getByText("There's already a holiday on this date.")).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Add holiday' })).toBeDisabled()
  })

  it('deletes a holiday after a confirm', async () => {
    serve()
    mock(apiDelete).mockResolvedValue(undefined)
    panel()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete New Year' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/schools/${SCHOOL}/academic-years/${YEAR}/holidays/h1`, quiet))
  })

  it('previews the holiday list without the days already added, then adds the rest', async () => {
    serve()
    mock(apiPost).mockResolvedValue({})
    panel()

    fireEvent.click(await screen.findByRole('button', { name: 'Add from holiday list' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Labour Day')).toBeInTheDocument()
    expect(within(dialog).getByText('Festival break')).toBeInTheDocument()
    expect(within(dialog).queryByText('New Year')).not.toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/holiday-seeds', { archetype: 'PABSON', region: 'NPL', year: 2083 })

    fireEvent.click(within(dialog).getByRole('button', { name: 'Add 2 holidays' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2))
    expect(apiPost).toHaveBeenCalledWith(`/schools/${SCHOOL}/academic-years/${YEAR}/holidays`, { name: 'Labour Day', date: '2026-05-01', holidayType: 'federal' }, quiet)
    expect(apiPost).toHaveBeenCalledWith(
      `/schools/${SCHOOL}/academic-years/${YEAR}/holidays`,
      { name: 'Festival break', date: '2026-10-01', endDate: '2026-10-03', holidayType: 'break' },
      quiet,
    )
    expect(toast.success).toHaveBeenCalledWith('2 holidays added')
  })

  it('lists the ones that failed and keeps the dialog open', async () => {
    serve()
    mock(apiPost).mockResolvedValueOnce({}).mockRejectedValueOnce(Object.assign(new Error('Bad'), {
      response: { status: 400, data: { statusCode: 400, message: 'Invalid date' } },
    }))
    panel()

    fireEvent.click(await screen.findByRole('button', { name: 'Add from holiday list' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Add 2 holidays' }))

    expect(await within(dialog).findByText("1 holiday couldn't be added")).toBeInTheDocument()
    expect(within(dialog).getByText('Festival break: Invalid date')).toBeInTheDocument()
  })

  it('shows a role message when the holiday list is refused', async () => {
    serve({ refused: true })
    panel()

    expect(await screen.findByText("Your role can't view holidays.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add holiday' })).not.toBeInTheDocument()
  })
})
