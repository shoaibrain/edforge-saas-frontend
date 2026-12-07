/**
 * Period writes on Periods and bells (S5-05, P-8 board 8), mocked at the
 * apiGet/apiPost/apiPatch/apiDelete boundary so each write's method, path and
 * body are pinned. One editor for both sources: a class-period set writes
 * /class-periods (its set is `periodSet`), a bell set PATCHes its bell
 * schedule's periods. Overlaps inside a set are refused before the write; a
 * 409 is said in the same words.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { BELL_ACADEMIC, BELL_EXAM, CLASS_PERIODS, UPPER } from './fixtures'

const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => nav.search, useNavigate: () => nav.navigate }))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api'
import PeriodsAndBellsPage from '../index'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const PERIODS = '/schools/school-hill/class-periods'
const BELLS = '/schools/school-hill/bell-schedules'
const QUIET = { meta: { gracefulDegradation: true } }
const idOf = (name: string) => UPPER.find((p) => p.classPeriodName === name)!.periodId

const failure = (status: number, message: string) => Object.assign(new Error(message), { response: { status, data: { statusCode: status, message } } })

function serve(bells: unknown[] = [BELL_EXAM, BELL_ACADEMIC]) {
  mock(apiGet).mockImplementation((path: string) =>
    Promise.resolve(path === PERIODS ? { items: CLASS_PERIODS, hasMore: false } : { items: bells, hasMore: false }),
  )
}

const reads = (path: string) => mock(apiGet).mock.calls.filter(([p]) => p === path).length

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <PeriodsAndBellsPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  nav.search = { set: 'set:Upper' }
  serve()
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  resetViewport()
  await initI18n().changeLanguage('en')
})

async function openRow(name: string) {
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: `Edit ${name}` }))
  return screen.findByRole('dialog', { name: `Edit ${name}` })
}

async function openNew() {
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Add period' }))
  return screen.findByRole('dialog', { name: 'Add period' })
}

const save = (panel: HTMLElement) => fireEvent.click(within(panel).getByRole('button', { name: 'Save period' }))
const field = (panel: HTMLElement, label: string) => within(panel).getByLabelText(new RegExp(`^${label}`))

describe('a class-period set', () => {
  it('adds a period to the chosen set: POST /class-periods with its periodSet', async () => {
    mock(apiPost).mockResolvedValue({ ...UPPER[0], periodId: 'p-new' })
    const panel = await openNew()
    expect(field(panel, 'Starts')).toHaveValue('16:00')
    expect(within(panel).getByRole('button', { name: /Bell set/ })).toHaveTextContent('Upper')
    fireEvent.change(field(panel, 'Name'), { target: { value: 'Period 8' } })
    fireEvent.change(field(panel, 'Ends'), { target: { value: '16:40' } })
    expect(within(panel).getByText('40 min')).toBeInTheDocument()
    const before = reads(PERIODS)
    save(panel)
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        PERIODS,
        { classPeriodName: 'Period 8', startTime: '16:00', endTime: '16:40', sortOrder: 9, periodType: 'instructional', isAcademic: true, periodSet: 'Upper' },
        QUIET,
      ),
    )
    expect(toast.success).toHaveBeenCalledWith('Period 8 saved')
    await waitFor(() => expect(reads(PERIODS)).toBe(before + 1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('edits a period: PATCH /class-periods/:id with what changed only', async () => {
    mock(apiPatch).mockResolvedValue(UPPER[0])
    const panel = await openRow('Upper P5')
    expect(field(panel, 'Name')).toHaveValue('Period 5')
    expect(within(panel).getByRole('button', { name: 'Class' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.change(field(panel, 'Ends'), { target: { value: '14:20' } })
    expect(within(panel).getByText('35 min')).toBeInTheDocument()
    save(panel)
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${PERIODS}/${idOf('Period 5')}`, { endTime: '14:20' }, QUIET))
  })

  it('saves a change of kind as the period type and whether it counts as class time', async () => {
    mock(apiPatch).mockResolvedValue(UPPER[0])
    const panel = await openRow('Upper P5')
    fireEvent.click(within(panel).getByRole('button', { name: 'Break' }))
    save(panel)
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${PERIODS}/${idOf('Period 5')}`, { periodType: 'recess', isAcademic: false }, QUIET))
  })

  it('keeps lunch as lunch, and makes a break Other as an assembly', async () => {
    mock(apiPatch).mockResolvedValue(UPPER[0])
    const panel = await openRow('Lunch')
    expect(within(panel).getByRole('button', { name: 'Break' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(panel).getByRole('button', { name: 'Other' }))
    save(panel)
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${PERIODS}/${idOf('Lunch')}`, { periodType: 'assembly' }, QUIET))
  })

  it('moves a period to another class-period set, never to a bell set', async () => {
    mock(apiPatch).mockResolvedValue(UPPER[0])
    const panel = await openRow('Upper P7')
    await userEvent.click(within(panel).getByRole('button', { name: /Bell set/ }))
    expect(screen.queryByRole('option', { name: /Regular day/ })).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'No set' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: 'Fri' }))
    save(panel)
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${PERIODS}/${idOf('Period 7')}`, { periodSet: 'Fri' }, QUIET))
  })

  it('takes a period out of its set with periodSet null', async () => {
    mock(apiPatch).mockResolvedValue(UPPER[0])
    const panel = await openRow('Upper P7')
    await userEvent.click(within(panel).getByRole('button', { name: /Bell set/ }))
    await userEvent.click(screen.getByRole('option', { name: 'No set' }))
    save(panel)
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${PERIODS}/${idOf('Period 7')}`, { periodSet: null }, QUIET))
  })

  it('refuses an overlap inside the set before writing, naming the period in the way', async () => {
    const panel = await openRow('Upper P5')
    fireEvent.change(field(panel, 'Starts'), { target: { value: '13:30' } })
    save(panel)
    expect(within(panel).getByRole('alert')).toHaveTextContent('Lunch (1:15 to 1:45) is already at that time in this set.')
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('checks the name and the times before writing', async () => {
    const panel = await openNew()
    fireEvent.change(field(panel, 'Ends'), { target: { value: '15:00' } })
    save(panel)
    expect(within(panel).getByText('Give it a name.')).toBeInTheDocument()
    expect(within(panel).getByText('Ends must be after Starts.')).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('says a 409 from the server in the same words, and keeps the panel open', async () => {
    mock(apiPost).mockRejectedValue(failure(409, 'Class period overlaps an existing period in set Upper'))
    const panel = await openNew()
    fireEvent.change(field(panel, 'Name'), { target: { value: 'Period 8' } })
    fireEvent.change(field(panel, 'Ends'), { target: { value: '16:40' } })
    save(panel)
    expect(await within(panel).findByRole('alert')).toHaveTextContent('That clashes with another period in this set. Check the times and try again.')
    expect(screen.getByRole('dialog', { name: 'Add period' })).toBeInTheDocument()
  })

  it('shows what the server did not accept', async () => {
    mock(apiPatch).mockRejectedValue(failure(400, 'sortOrder must not be greater than 60'))
    const panel = await openRow('Upper P5')
    fireEvent.change(field(panel, 'Name'), { target: { value: 'Maths' } })
    save(panel)
    expect(await within(panel).findByRole('alert')).toHaveTextContent("That wasn't accepted: sortOrder must not be greater than 60")
  })

  it('closes without a write when nothing changed', async () => {
    const panel = await openRow('Upper P5')
    save(panel)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('deletes a period after asking: DELETE /class-periods/:id', async () => {
    mock(apiDelete).mockResolvedValue(undefined)
    const panel = await openRow('Upper P5')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete period' }))
    const ask = within(panel).getByRole('group', { name: 'Delete period' })
    expect(ask).toHaveTextContent('Delete Upper P5?')
    fireEvent.click(within(ask).getByRole('button', { name: 'Delete period' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`${PERIODS}/${idOf('Period 5')}`, QUIET))
    expect(toast.success).toHaveBeenCalledWith('Period 5 deleted')
  })
})

describe('a bell set', () => {
  beforeEach(() => {
    nav.search = { set: 'bell:bell-exam' }
  })

  const sitting = (n: number, name: string, startTime: string, endTime: string, durationMinutes = 45) => ({
    classPeriodName: name,
    periodNumber: n,
    startTime,
    endTime,
    durationMinutes,
    periodType: 'instructional',
    isAcademic: true,
  })

  it('edits a period: PATCH /bell-schedules/:id with the whole list in clock order', async () => {
    mock(apiPatch).mockResolvedValue(BELL_EXAM)
    const panel = await openRow('Sitting 2')
    expect(field(panel, 'Name')).toHaveValue('Sitting 2')
    fireEvent.change(field(panel, 'Ends'), { target: { value: '14:00' } })
    const before = reads(BELLS)
    save(panel)
    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith(
        `${BELLS}/bell-exam`,
        { classPeriods: [sitting(0, 'Sitting 1', '10:00', '13:00'), sitting(1, 'Sitting 2', '13:30', '14:00', 30)] },
        QUIET,
      ),
    )
    await waitFor(() => expect(reads(BELLS)).toBe(before + 1))
  })

  it('adds a period to the set', async () => {
    mock(apiPatch).mockResolvedValue(BELL_EXAM)
    const panel = await openNew()
    expect(field(panel, 'Starts')).toHaveValue('14:30')
    fireEvent.change(field(panel, 'Name'), { target: { value: 'Sitting 3' } })
    fireEvent.change(field(panel, 'Ends'), { target: { value: '15:30' } })
    save(panel)
    await waitFor(() =>
      expect(apiPatch).toHaveBeenCalledWith(
        `${BELLS}/bell-exam`,
        { classPeriods: [sitting(0, 'Sitting 1', '10:00', '13:00'), sitting(1, 'Sitting 2', '13:30', '14:30'), sitting(2, 'Sitting 3', '14:30', '15:30', 60)] },
        QUIET,
      ),
    )
  })

  it('moves a period to another bell set: adds it there, then takes it out here', async () => {
    mock(apiPatch).mockResolvedValue(BELL_EXAM)
    const panel = await openRow('Sitting 2')
    await userEvent.click(within(panel).getByRole('button', { name: /Bell set/ }))
    expect(screen.queryByRole('option', { name: 'Upper' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: /^Regular day/ }))
    save(panel)
    await waitFor(() => expect(apiPatch).toHaveBeenCalledTimes(2))
    const [first, second] = mock(apiPatch).mock.calls
    expect(first[0]).toBe(`${BELLS}/bell-academic`)
    expect(first[1].classPeriods.map((p: { classPeriodName: string; periodNumber: number }) => [p.periodNumber, p.classPeriodName])).toEqual([
      [0, 'Period 1'],
      [1, 'Recess'],
      [2, 'Period 2'],
      [3, 'Sitting 2'],
    ])
    expect(second).toEqual([`${BELLS}/bell-exam`, { classPeriods: [sitting(0, 'Sitting 1', '10:00', '13:00')] }, QUIET])
  })

  it('deletes a period by saving the set without it', async () => {
    mock(apiPatch).mockResolvedValue(BELL_EXAM)
    const panel = await openRow('Sitting 2')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete period' }))
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Delete period' })).getByRole('button', { name: 'Delete period' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${BELLS}/bell-exam`, { classPeriods: [sitting(0, 'Sitting 1', '10:00', '13:00')] }, QUIET))
  })

  it("won't delete a bell set's last period", async () => {
    serve([{ ...BELL_EXAM, classPeriods: [BELL_EXAM.classPeriods[0]] }, BELL_ACADEMIC])
    const panel = await openRow('Sitting 1')
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete period' }))
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Delete period' })).getByRole('button', { name: 'Delete period' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('A bell set keeps at least one period. Delete the bell set instead.')
    expect(apiPatch).not.toHaveBeenCalled()
  })
})

describe('phone', () => {
  it('opens a period from its row in a sheet, and saves from the header', async () => {
    setPhone()
    mock(apiPatch).mockResolvedValue(UPPER[0])
    renderPage()
    const upper = await screen.findByRole('region', { name: 'Upper' })
    fireEvent.click(within(upper).getByRole('button', { name: /^Upper P5/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit Upper P5' })
    fireEvent.change(field(sheet, 'Name'), { target: { value: 'Maths' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${PERIODS}/${idOf('Period 5')}`, { classPeriodName: 'Maths' }, QUIET))
  })

  it("adds a period from a set's Add", async () => {
    setPhone()
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Add a period to Fri' }))
    const sheet = await screen.findByRole('dialog', { name: 'Add period' })
    expect(within(sheet).getByRole('button', { name: /Bell set/ })).toHaveTextContent('Fri')
    expect(field(sheet, 'Starts')).toHaveValue('12:00')
  })
})

describe('Nepali', () => {
  it('names the period editor in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'घण्टी थप्नुहोस्' }))
    const panel = await screen.findByRole('dialog', { name: 'घण्टी थप्नुहोस्' })
    expect(within(panel).getByText('यो सेटमा अर्को घण्टीसँग समय जुध्न सक्दैन। पछिका घण्टी तपाईंले सारेपछि मात्र सर्छन्।')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'विश्राम' })).toBeInTheDocument()
  })
})
