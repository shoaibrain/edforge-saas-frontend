/**
 * Bell set writes on Periods and bells (S5-04, P-8 board 7), mocked at the
 * apiGet/apiPost/apiPatch/apiDelete boundary so each write's method, path and
 * body are pinned: add from a preset or blank, rename, make default, delete,
 * and what a 409 or a refused body says. Desktop side panel and phone sheet.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import { BELL_ACADEMIC, BELL_EXAM, CLASS_PERIODS } from './fixtures'

const nav = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => nav.search, useNavigate: () => nav.navigate }))
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/date-utils', async (importOriginal) => ({ ...(await importOriginal<object>()), schoolToday: () => '2027-04-14' }))
vi.mock('@/lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api'
import PeriodsAndBellsPage from '../index'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const BELLS = '/schools/school-hill/bell-schedules'
const QUIET = { meta: { gracefulDegradation: true } }

const failure = (status: number, message: string, code?: string) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, message, ...(code && { code }) } } })

function serve(bells: unknown[] = [BELL_EXAM, BELL_ACADEMIC]) {
  mock(apiGet).mockImplementation((path: string) =>
    Promise.resolve(path.endsWith('/class-periods') ? { items: CLASS_PERIODS, hasMore: false } : { items: bells, hasMore: false }),
  )
}

const bellReads = () => mock(apiGet).mock.calls.filter(([p]) => p === BELLS).length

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
  nav.search = {}
  serve()
  setDesktop({ width: 1280, height: 800 })
})

afterEach(async () => {
  resetViewport()
  await initI18n().changeLanguage('en')
})

async function openNew() {
  fireEvent.click(await screen.findByRole('button', { name: 'Add bell set' }))
  return screen.findByRole('dialog', { name: 'Add bell set' })
}

async function openExam() {
  nav.search = { set: 'bell:bell-exam' }
  renderPage()
  fireEvent.click(await screen.findByRole('button', { name: 'Edit bell set' }))
  return screen.findByRole('dialog', { name: 'Edit Exam day' })
}

describe('add a bell set', () => {
  it('starts from the school-day preset: POST /bell-schedules/preset, then shows the new set', async () => {
    mock(apiPost).mockResolvedValue({ ...BELL_ACADEMIC, bellScheduleId: 'bell-new', bellScheduleName: 'Academic Day', isDefault: false })
    renderPage()
    const panel = await openNew()
    expect(within(panel).getByRole('button', { name: 'School day' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(panel).getByRole('switch', { name: 'Make it the default' })).toHaveAttribute('aria-checked', 'false')
    const before = bellReads()
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))

    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(`${BELLS}/preset`, { type: 'academic', effectiveDate: '2027-04-14', isDefault: false }, QUIET))
    await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { set: 'bell:bell-new' } })))
    expect(toast.success).toHaveBeenCalledWith('Academic Day added')
    await waitFor(() => expect(bellReads()).toBe(before + 1))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('starts from the exam-day preset with a name and as the default', async () => {
    mock(apiPost).mockResolvedValue({ ...BELL_EXAM, bellScheduleId: 'bell-new', bellScheduleName: 'Board exams' })
    renderPage()
    const panel = await openNew()
    fireEvent.click(within(panel).getByRole('button', { name: 'Exam day' }))
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: '  Board exams ' } })
    fireEvent.click(within(panel).getByRole('switch', { name: 'Make it the default' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`${BELLS}/preset`, { type: 'exam_day', effectiveDate: '2027-04-14', isDefault: true, bellScheduleName: 'Board exams' }, QUIET),
    )
  })

  it('starts blank with its first period: POST /bell-schedules', async () => {
    mock(apiPost).mockResolvedValue({ ...BELL_EXAM, bellScheduleId: 'bell-fri', bellScheduleName: 'Friday' })
    renderPage()
    const panel = await openNew()
    fireEvent.click(within(panel).getByRole('button', { name: 'Blank' }))
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Friday' } })
    fireEvent.change(within(panel).getByLabelText(/^Starts/), { target: { value: '10:00' } })
    fireEvent.change(within(panel).getByLabelText(/^Ends/), { target: { value: '10:40' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        BELLS,
        {
          bellScheduleName: 'Friday',
          dayType: 'regular',
          effectiveDate: '2027-04-14',
          isDefault: false,
          isActive: true,
          classPeriods: [{ classPeriodName: 'Period 1', periodNumber: 0, periodType: 'instructional', startTime: '10:00', endTime: '10:40', durationMinutes: 40, isAcademic: true }],
        },
        QUIET,
      ),
    )
  })

  it('checks a blank set before it writes: a name, both times, and an end after the start', async () => {
    renderPage()
    const panel = await openNew()
    fireEvent.click(within(panel).getByRole('button', { name: 'Blank' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    expect(within(panel).getByText('Give it a name.')).toBeInTheDocument()
    expect(within(panel).getAllByText('Pick a time.')).toHaveLength(2)
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Friday' } })
    fireEvent.change(within(panel).getByLabelText(/^Starts/), { target: { value: '11:00' } })
    fireEvent.change(within(panel).getByLabelText(/^Ends/), { target: { value: '10:40' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    expect(within(panel).getByText('Ends must be after Starts.')).toBeInTheDocument()
    expect(apiPost).not.toHaveBeenCalled()
  })

  it('says so when the server refuses it with a conflict, and keeps the panel open', async () => {
    mock(apiPost).mockRejectedValue(failure(409, 'Bell schedule name already exists'))
    renderPage()
    const panel = await openNew()
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Another bell set clashes with this one. Check the name and try again.')
    expect(screen.getByRole('dialog', { name: 'Add bell set' })).toBeInTheDocument()
  })

  it('shows what the server did not accept', async () => {
    mock(apiPost).mockRejectedValue(failure(400, 'effectiveDate must be within the academic year'))
    renderPage()
    const panel = await openNew()
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent("That wasn't accepted: effectiveDate must be within the academic year")
  })

  it('is offered when the school has no sets yet', async () => {
    mock(apiGet).mockResolvedValue({ items: [], hasMore: false })
    renderPage()
    expect(await screen.findByText('This school has no periods or bell schedules yet.')).toBeInTheDocument()
    const panel = await openNew()
    expect(within(panel).getByRole('switch', { name: 'Make it the default' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('edit a bell set', () => {
  it('renames it: PATCH /bell-schedules/:id with the name only', async () => {
    mock(apiPatch).mockResolvedValue({ ...BELL_EXAM, bellScheduleName: 'Exam week' })
    const panel = await openExam()
    const name = within(panel).getByLabelText(/^Name/)
    expect(name).toHaveValue('Exam day')
    fireEvent.change(name, { target: { value: 'Exam week' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${BELLS}/bell-exam`, { bellScheduleName: 'Exam week' }, QUIET))
    expect(toast.success).toHaveBeenCalledWith('Exam week saved')
  })

  it('closes without a write when nothing changed, and needs a name', async () => {
    const panel = await openExam()
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: ' ' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    expect(within(panel).getByText('Give it a name.')).toBeInTheDocument()
    fireEvent.change(within(panel).getByLabelText(/^Name/), { target: { value: 'Exam day' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save bell set' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('makes it the default at once: POST /bell-schedules/:id/set-default', async () => {
    mock(apiPost).mockResolvedValue({ ...BELL_EXAM, isDefault: true })
    const panel = await openExam()
    const before = bellReads()
    fireEvent.click(within(panel).getByRole('button', { name: 'Make default' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(`${BELLS}/bell-exam/set-default`, {}, QUIET))
    expect(toast.success).toHaveBeenCalledWith('Exam day is now the default')
    await waitFor(() => expect(bellReads()).toBe(before + 1))
  })

  it('tries set-default once more when another write raced it, then says so', async () => {
    mock(apiPost).mockRejectedValue(failure(409, 'contended', 'SINGLE_HOLDER_CONTENDED'))
    const panel = await openExam()
    fireEvent.click(within(panel).getByRole('button', { name: 'Make default' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Another change was saving at the same time. Try again.')
    expect(apiPost).toHaveBeenCalledTimes(2)
  })

  it('shows the default set as the default, with no button', async () => {
    nav.search = { set: 'bell:bell-academic' }
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit bell set' }))
    const panel = await screen.findByRole('dialog', { name: 'Edit Regular day' })
    expect(within(panel).getByText('Default bell set')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Make default' })).not.toBeInTheDocument()
  })

  it('deletes it after asking: DELETE /bell-schedules/:id', async () => {
    mock(apiDelete).mockResolvedValue(undefined)
    const panel = await openExam()
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete bell set' }))
    const ask = within(panel).getByRole('group', { name: 'Delete bell set' })
    expect(ask).toHaveTextContent('Delete Exam day and its 2 periods?')
    expect(apiDelete).not.toHaveBeenCalled()
    fireEvent.click(within(ask).getByRole('button', { name: 'Delete bell set' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`${BELLS}/bell-exam`, QUIET))
    expect(toast.success).toHaveBeenCalledWith('Exam day deleted')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps it when the question is answered Keep', async () => {
    const panel = await openExam()
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete bell set' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Keep' }))
    expect(within(panel).queryByRole('group', { name: 'Delete bell set' })).not.toBeInTheDocument()
    expect(apiDelete).not.toHaveBeenCalled()
  })

  it('says a refused delete in words', async () => {
    mock(apiDelete).mockRejectedValue(failure(403, 'Forbidden resource'))
    const panel = await openExam()
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete bell set' }))
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Delete bell set' })).getByRole('button', { name: 'Delete bell set' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent("You can't change this school's periods.")
  })

  it('says a bell set classes still follow cannot be deleted, by its code (#1628)', async () => {
    mock(apiDelete).mockRejectedValue(failure(409, 'in use', 'BELL_SCHEDULE_IN_USE'))
    const panel = await openExam()
    fireEvent.click(within(panel).getByRole('button', { name: 'Delete bell set' }))
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Delete bell set' })).getByRole('button', { name: 'Delete bell set' }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent('Classes still follow this bell set.')
  })

  it('offers no bell set editing on a class-period set', async () => {
    nav.search = { set: 'set:Upper' }
    renderPage()
    await screen.findByRole('table', { name: 'Upper periods' })
    expect(screen.queryByRole('button', { name: 'Edit bell set' })).not.toBeInTheDocument()
  })
})

describe('phone', () => {
  it('edits a bell set in a sheet with Cancel and Save in its header', async () => {
    setPhone()
    mock(apiPatch).mockResolvedValue(BELL_EXAM)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Exam day' }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit Exam day' })
    fireEvent.change(within(sheet).getByLabelText(/^Name/), { target: { value: 'Exams' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`${BELLS}/bell-exam`, { bellScheduleName: 'Exams' }, QUIET))
  })

  it('adds a bell set from the row under the sets', async () => {
    setPhone()
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Add bell set' }))
    const sheet = await screen.findByRole('dialog', { name: 'Add bell set' })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(apiPost).not.toHaveBeenCalled()
  })
})

describe('Nepali', () => {
  it('names the bell set writes in Nepali', async () => {
    await initI18n().changeLanguage('ne')
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'बेल सेट थप्नुहोस्' }))
    const panel = await screen.findByRole('dialog', { name: 'बेल सेट थप्नुहोस्' })
    expect(within(panel).getByRole('button', { name: 'परीक्षा दिन' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'बेल सेट सुरक्षित गर्नुहोस्' })).toBeInTheDocument()
  })
})
