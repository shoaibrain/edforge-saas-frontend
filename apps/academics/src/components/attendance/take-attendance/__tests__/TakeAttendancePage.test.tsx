/// <reference types="@testing-library/jest-dom" />
/**
 * Take attendance (place take-attendance, locked screen academics-classes-rollcall):
 * roles, the one-tap full class, a tap for absent, Save through the offline
 * queue, and Cancel asking only when marks would be lost (Academics 22, T-2).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'

const allowed = vi.hoisted(() => ({ value: true }))
const navigate = vi.hoisted(() => vi.fn())
const persistLocally = vi.hoisted(() => vi.fn())
const switchedOn = vi.hoisted(() => ({ value: true }))
const online = vi.hoisted(() => ({ value: true }))
const waiting = vi.hoisted(() => ({ value: null as null | unknown[] }))
const save = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const saveStatus = vi.hoisted(() => ({ value: 'idle' }))
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const calendarSystem = vi.hoisted(() => ({ value: 'gregorian' }))
const clearMark = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const records = vi.hoisted(() => ({ value: [] as Array<Record<string, unknown>> }))
const leave = vi.hoisted(() => ({ on: false, items: [] as Array<Record<string, unknown>> }))
const paused = vi.hoisted(() => ({ value: false }))
const healthAlerts = vi.hoisted(() => vi.fn(() => Promise.resolve([] as Array<{ studentId: string; alert: string; source: 'nurse' | 'record' }>)))
const section: Record<string, unknown> = { sectionId: 'sec-8b', schoolId: 'school-1', sectionName: 'Grade 8 B' }

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }) }))
vi.mock('@tanstack/react-router', () => ({ Navigate: (props: { search: object }) => <output data-testid="to">{JSON.stringify(props.search)}</output>, useNavigate: () => navigate, useSearch: () => search.value, useParams: () => ({ sectionId: 'sec-8b' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({
  ...(await orig<object>()),
  useSchoolToday: () => '2027-02-10',
  useSchoolSettings: () => ({ timezone: 'America/Denver', calendarSystem: calendarSystem.value }),
}))
const periods = vi.hoisted(() => ({ value: [] as object[] }))
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<object>()), useTimetable: () => ({ data: { periods: periods.value } }) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => leave.on }))
vi.mock('@edforge/api-client/school-life', async (orig) => ({
  ...(await orig<object>()),
  listLeaveQueue: () => Promise.resolve({ items: leave.items }),
}))
vi.mock('../../../../services/health-alert.service', () => ({ listHealthAlerts: healthAlerts }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ usePermission: () => allowed.value, useAcadFlag: (flag: string) => flag === 'acadTakeAttendancePage' && switchedOn.value }))
vi.mock('../../../../hooks/useSections', () => ({
  useSection: () => (paused.value ? { data: undefined, isError: false, fetchStatus: 'paused', error: null, refetch: vi.fn() } : { data: section, isError: false, refetch: vi.fn() }),
  useSectionRoster: () => ({
    isLoading: false,
    data: {
      students: [
        { studentId: 's1', studentName: 'Ethan Carter', studentNumber: 'SR 2024-0412' },
        { studentId: 's2', studentName: 'Simon Myers', studentNumber: 'SR 2024-0418' },
      ],
    },
    refetch: vi.fn(),
  }),
}))
vi.mock('../../../../hooks/useSectionAttendance', () => ({
  useSectionAttendanceRecords: () => ({ isLoading: false, isError: false, data: records.value, refetch: vi.fn() }),
  useRecordBulkSectionAttendance: () => ({ mutateAsync: vi.fn() }),
  useClearSectionAttendance: () => ({ mutateAsync: clearMark }),
}))
vi.mock('../../../../hooks/useAttendance', () => ({
  useCalendarDate: () => ({ data: { isInstructionalDay: true } }),
  useAttendancePolicy: () => ({ data: { effectiveMode: 'section' } }),
  usePresenceLocks: () => ({ data: { locks: [] } }),
}))
vi.mock('../../../../hooks/useOfflineAttendance', () => ({
  useOfflineAttendance: () => ({ saveStatus: saveStatus.value, isOnline: online.value, pending: waiting.value, persistLocally, save, keepDraft: vi.fn(), dropDraft: vi.fn(), clearSaved: vi.fn(), draft: null, refusal: null }),
}))

vi.mock('../../../../hooks/useStaff', () => ({ useStaffNames: () => () => 'Claire Greene' }))
vi.mock('../../../../hooks/useDayStatus', () => ({ useSchoolCalendarRange: () => ({ isLoading: false, data: new Map([['2027-02-08', { date: '2027-02-08', isInstructionalDay: false }]]) }) }))

import { TakeAttendancePage } from '../TakeAttendancePage'

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TakeAttendancePage />
    </QueryClientProvider>,
  )
}

describe('Take attendance', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    search.value = {}
    paused.value = false
    allowed.value = true
    records.value = []
    saveStatus.value = 'idle'
    online.value = true
    switchedOn.value = true
    waiting.value = null
    leave.on = false
    leave.items = []
    delete section.status
    delete section.endDate
  })

  const savedDay = [
    { studentId: 's1', status: 'present', version: 1, updatedAt: '2027-02-09T16:44:00Z', updatedBy: 'u1' },
    { studentId: 's2', status: 'absent', version: 1, updatedAt: '2027-02-09T16:44:00Z', updatedBy: 'u1' },
  ]

  it('changing today, someone who has come in is said to be late, not absent', async () => {
    search.value = { saved: 1 }
    records.value = savedDay.map((r) => ({ ...r, updatedAt: '2027-02-10T16:41:00Z' }))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const page = () => (
      <QueryClientProvider client={client}>
        <TakeAttendancePage />
      </QueryClientProvider>
    )
    const { rerender } = render(page())
    await userEvent.click(screen.getAllByRole('button', { name: 'Change attendance' })[0])
    // The router drops ?saved=1; the mock does it by hand.
    search.value = {}
    rerender(page())
    expect(screen.queryByText(/came in at/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^Came in/ }))
    expect(screen.getByText(/^Changing the .* save\. Simon Myers came in at .*, so they show as late, not absent\.$/)).toBeInTheDocument()
  })

  it('a past day opens as the saved page, saying who saved it', () => {
    search.value = { day: '2027-02-09', saved: 1 }
    records.value = savedDay
    show()
    expect(screen.getByText('Claire Greene saved this day at 9:44 AM.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Day: Tuesday, February 9. Choose another day' })).toBeInTheDocument()
    expect(screen.getByText(/Tuesday, February 9, 2027/)).toBeInTheDocument()
  })

  it('a past day with nothing saved opens not marked, and opening and leaving it writes nothing', async () => {
    search.value = { day: '2027-02-09' }
    records.value = []
    const view = show()
    expect(screen.getByRole('button', { name: 'Ethan Carter, Not marked' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Simon Myers, Not marked' })).toBeInTheDocument()
    expect(screen.queryByText(/Everyone starts here/)).toBeNull()
    expect(screen.queryByText(/anyone who is missing/)).toBeNull()
    const button = screen.getAllByRole('button', { name: 'Save attendance' })[0]
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(button)
    await userEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    expect(screen.queryByRole('dialog')).toBeNull()
    view.unmount()
    expect(persistLocally).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    expect(clearMark).not.toHaveBeenCalled()
  })

  it('a past day with nothing saved saves only the marks that were set', async () => {
    search.value = { day: '2027-02-09' }
    records.value = []
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Ethan Carter, Not marked' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    expect(persistLocally).toHaveBeenCalledWith([expect.objectContaining({ studentId: 's1', status: 'present' })])
  })

  it('a day in the address that is no real day opens today', () => {
    for (const day of ['2027-00-00', '2027-01-99']) {
      search.value = { day }
      const view = show()
      expect(screen.getByText(/February 10, 2027/)).toBeInTheDocument()
      view.unmount()
    }
  })

  it('Escape closes the month', async () => {
    search.value = { saved: 1 }
    records.value = savedDay
    show()
    await userEvent.click(screen.getByRole('button', { name: /Choose another day/ }))
    expect(screen.getByRole('dialog', { name: 'Choose a day' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Choose a day' })).toBeNull()
  })

  it('the picker offers school days up to today and opens the one chosen', async () => {
    search.value = { saved: 1 }
    records.value = savedDay
    show()
    await userEvent.click(screen.getByRole('button', { name: /Choose another day/ }))
    expect(screen.getByRole('button', { name: 'Monday, February 8, no school' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Thursday, February 11, not yet' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Tuesday, February 9' }))
    expect(navigate.mock.calls.at(-1)?.[0].search({})).toEqual({ day: '2027-02-09', saved: 1 })
  })

  it('a cleared mark is asked once, then deleted on Save, and nothing is written as present or absent', async () => {
    search.value = { day: '2027-02-09' }
    records.value = savedDay
    show()
    expect(screen.getByText("Changing the attendance saved for Tuesday, February 9, 2027. Families aren't sent a new message about a past day.")).toBeInTheDocument()
    await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name: /^Simon Myers, Absent/ }) })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear saved mark' }))
    expect(screen.getByText(/they will show as not marked/)).toHaveTextContent('For Tuesday, February 9')
    await userEvent.click(screen.getByRole('button', { name: 'Clear mark' }))
    expect(screen.getByRole('button', { name: 'Simon Myers, Not marked' })).toBeInTheDocument()
    expect(clearMark).not.toHaveBeenCalled()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save changes' })[0])
    expect(clearMark).toHaveBeenCalledWith(expect.objectContaining({ date: '2027-02-09', studentId: 's2' }))
    expect(persistLocally).not.toHaveBeenCalled()
  })

  it('a clear is not queued offline: the save is refused and the mark kept', async () => {
    online.value = false
    search.value = { day: '2027-02-09' }
    records.value = savedDay
    show()
    await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name: /^Simon Myers, Absent/ }) })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear saved mark' }))
    await userEvent.click(screen.getByRole('button', { name: 'Clear mark' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save changes' })[0])
    expect(clearMark).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save attendance.")
  })

  it('while marks are being cleared, an earlier failure does not give Save back', async () => {
    let done = () => {}
    clearMark.mockImplementationOnce(() => new Promise<void>((resolve) => { done = () => resolve() }))
    saveStatus.value = 'error'
    search.value = { day: '2027-02-09' }
    records.value = savedDay
    show()
    await userEvent.pointer({ keys: '[MouseRight]', target: screen.getByRole('button', { name: /^Simon Myers, Absent/ }) })
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear saved mark' }))
    await userEvent.click(screen.getByRole('button', { name: 'Clear mark' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save changes' })[0])
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    for (const button of screen.queryAllByRole('button', { name: /Sav/ })) await userEvent.click(button)
    expect(clearMark).toHaveBeenCalledTimes(1)
    await act(async () => done())
  })

  it('a re-read of the roll keeps what is being typed in the reason sheet', async () => {
    search.value = { saved: 1 }
    const view = show()
    const reread = (version: number) => {
      records.value = [{ studentId: 's2', status: 'absent', version }]
      view.rerender(
        <QueryClientProvider client={new QueryClient()}>
          <TakeAttendancePage />
        </QueryClientProvider>,
      )
    }
    // Marked on another device after this page opened.
    reread(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Add reason', description: /Simon Myers/ }))
    await userEvent.type(screen.getByRole('textbox'), 'Has a cold')
    reread(2)
    expect(screen.getByRole('textbox')).toHaveValue('Has a cold')
  })

  it('shows what someone else marked, and writes over it only when told to', async () => {
    records.value = [{ studentId: 's1', status: 'present', version: 1 }, { studentId: 's2', status: 'present', version: 1 }]
    const user = userEvent.setup()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const page = () => <QueryClientProvider client={client}><TakeAttendancePage /></QueryClientProvider>
    const view = render(page())
    await user.click(screen.getByRole('button', { name: /^Simon Myers/ }))
    records.value = [{ studentId: 's1', status: 'present', version: 1 }, { studentId: 's2', status: 'late', version: 2 }]
    view.rerender(page())
    expect(screen.getByText(/Simon Myers: now Late/)).toBeInTheDocument()
    expect(persistLocally).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Save mine' }))
    expect(persistLocally).toHaveBeenCalledWith([expect.objectContaining({ studentId: 's2', expectedVersion: 2 })])
  })

  it('a read-only roll puts ?saved=1 in the address, so the phone keeps its way back', async () => {
    section.status = 'closed'
    section.endDate = '2026-11-24'
    show()
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '.', replace: true })))
    expect(navigate.mock.calls.at(-1)?.[0].search({})).toEqual({ saved: 1 })
  })

  it('a closed classroom is read only and says when it closed', async () => {
    section.status = 'closed'
    section.endDate = '2026-11-24'
    records.value = savedDay
    show()
    expect(screen.getByText('This classroom closed on November 24, 2026. You can read its attendance, but not change it.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Not here' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Change attendance' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add reason' })).toBeNull()
    // The faces only show the marks: read out, with nothing to press.
    expect(screen.getByText('Ethan Carter, here')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Ethan Carter/ })).toBeNull()
  })

  it('says it could not load, not loading for ever, when the connection is gone before anything was read', () => {
    paused.value = true
    show()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it("refuses a role that can't take attendance, in the locked screen's words", () => {
    allowed.value = false
    show()
    expect(screen.getByRole('heading', { level: 2, name: "Attendance is for the class's teachers" })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull()
  })

  it('names the class and the day, and starts everyone here so a full class is one Save', async () => {
    show()
    expect(screen.getByRole('heading', { level: 1, name: 'Grade 8 B attendance' })).toBeInTheDocument()
    expect(screen.getByText(/2 students/)).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    expect(persistLocally).toHaveBeenCalledWith([
      expect.objectContaining({ studentId: 's1', status: 'present' }),
      expect.objectContaining({ studentId: 's2', status: 'present' }),
    ])
    expect(save).toHaveBeenCalledTimes(1)
  })

  it("a subject class's roll names the period and room in place of the day", () => {
    Object.assign(section, { courseName: 'Math', keepsDailyRegister: false, roomNumber: '206' })
    periods.value = [{ sectionId: 'sec-8b', periodName: 'Period 3', startTime: '11:00' }]
    show()
    expect(screen.getByText(/^Math · Period 3 · 11:00 AM · Room 206 · \d+ students$/)).toBeInTheDocument()
    Object.assign(section, { courseName: undefined, keepsDailyRegister: undefined, roomNumber: undefined })
    periods.value = []
  })

  it('a tap marks a student absent, and Save sends that mark', async () => {
    show()
    await userEvent.click(screen.getAllByRole('button', { name: /^Simon Myers/ })[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    expect(persistLocally).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ studentId: 's2', status: 'absent' })]))
  })

  it('Cancel leaves at once when nothing would be lost', async () => {
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/classrooms/$sectionId', params: { sectionId: 'sec-8b' } }))
    expect(screen.queryByText('Leave without saving?')).toBeNull()
  })

  it('Cancel asks, naming the marks, when they would be lost; Keep marking stays', async () => {
    show()
    await userEvent.click(screen.getAllByRole('button', { name: /^Simon Myers/ })[0])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('dialog', { name: 'Leave without saving?' })).toBeInTheDocument()
    expect(screen.getByText("You marked Simon Myers absent. Nothing is saved yet, and parents aren't told.")).toBeInTheDocument()
    expect(screen.queryByText(/for this day yet/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Keep marking' }))
    expect(navigate).not.toHaveBeenCalled()
  })

  it('Cancel on a past day with nothing saved says nothing is saved for that day', async () => {
    search.value = { day: '2027-02-09' }
    records.value = []
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Ethan Carter, Not marked' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])
    expect(screen.getByText('You marked Ethan Carter here. Nothing is saved for this day yet.')).toBeInTheDocument()
    expect(screen.queryByText(/parents aren't told/)).toBeNull()
  })

  it('a failed save keeps the marks and says so; when the retry gets through, the page is saved', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const page = () => (
      <QueryClientProvider client={client}>
        <TakeAttendancePage />
      </QueryClientProvider>
    )
    const view = render(page())
    await userEvent.click(screen.getAllByRole('button', { name: /^Simon Myers/ })[0])
    save.mockImplementationOnce(() => {
      saveStatus.value = 'error'
      return Promise.resolve()
    })
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    view.rerender(page())
    expect(screen.getByText("Couldn't save attendance.")).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()

    saveStatus.value = 'saved'
    records.value = [
      { studentId: 's1', status: 'present', version: 1 },
      { studentId: 's2', status: 'absent', version: 1 },
    ]
    view.rerender(page())
    expect(screen.queryByText("Couldn't save attendance.")).toBeNull()
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '.', replace: true }))
  })

  it('Add reason on the saved page saves the reason with the mark, an excused absence as excused', async () => {
    records.value = [{ studentId: 's2', status: 'absent', version: 1 }]
    search.value = { saved: 1 }
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Add reason', description: /Simon Myers/ }))
    expect(screen.getByRole('dialog', { name: 'Why is Simon Myers absent?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Sick' }))
    await userEvent.click(screen.getByRole('button', { name: 'Excused' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save reason' }))
    expect(persistLocally).toHaveBeenCalledWith([expect.objectContaining({ studentId: 's2', status: 'excused', excuseReason: 'sick' })])
    expect(save).toHaveBeenCalledTimes(1)
    // Still on its way: the roll, not a page that says it is saved.
    expect(screen.queryByRole('button', { name: 'Add reason' })).not.toBeInTheDocument()
  })

  it('a late mark saved earlier shows the time the student came in, and sends it again with the next Save', async () => {
    records.value = [{ studentId: 's1', status: 'late', checkInTime: '09:36', version: 2 }]
    show()
    expect(await screen.findAllByText(/9:36/)).not.toHaveLength(0)
    // s2 has no mark on this saved day: one tap is here, a second absent.
    await userEvent.click(screen.getByRole('button', { name: 'Simon Myers, Not marked' }))
    await userEvent.click(screen.getByRole('button', { name: /^Simon Myers, here/ }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    expect(persistLocally).toHaveBeenCalledWith([expect.objectContaining({ studentId: 's2', status: 'absent' })])
  })

  it('a student with leave asked for today keeps the seat, unmarked by the leave, and is named under the seats', async () => {
    leave.on = true
    leave.items = [{ leaveId: 'l1', studentId: 's2', fromDate: '2027-02-10', toDate: '2027-02-12', days: 3, category: 'sick', status: 'pending' }]
    show()
    expect(await screen.findByText('Sick leave asked until Friday: Simon Myers')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Simon Myers, here/ })).toBeInTheDocument()
  })

  it('a student on approved leave keeps the seat, and the seat says so', async () => {
    leave.on = true
    leave.items = [{ leaveId: 'l1', studentId: 's2', fromDate: '2027-02-10', toDate: '2027-02-12', days: 3, category: 'sick', status: 'approved' }]
    show()
    expect(await screen.findByText('Sick leave until Friday: Simon Myers')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /^Simon Myers.*On leave/ })).toBeInTheDocument()
  })

  it('a day already marked for everyone opens as saved, however the page was reached', async () => {
    records.value = [
      { studentId: 's1', status: 'present', version: 1 },
      { studentId: 's2', status: 'absent', version: 1 },
    ]
    show()
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '.', replace: true })))
  })

  it('a refused save says so beside the button, keeps the marks, and the button tries again', async () => {
    const view = show()
    await userEvent.click(screen.getAllByRole('button', { name: /^Simon Myers/ })[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    saveStatus.value = 'error'
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <TakeAttendancePage />
      </QueryClientProvider>,
    )
    expect((await screen.findAllByRole('alert')).some((a) => /Couldn't save attendance\..*Your marks are kept\./.test(a.textContent ?? ''))).toBe(true)
    await userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0])
    expect(save).toHaveBeenCalledTimes(2)
    expect(persistLocally).toHaveBeenLastCalledWith(expect.arrayContaining([expect.objectContaining({ studentId: 's2', status: 'absent' })]))
  })

  it('a save with no signal says so once, and shows the saved page when it goes out', async () => {
    const view = show()
    const again = () =>
      view.rerender(
        <QueryClientProvider client={new QueryClient()}>
          <TakeAttendancePage />
        </QueryClientProvider>,
      )
    await userEvent.click(screen.getAllByRole('button', { name: /^Simon Myers/ })[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    online.value = false
    saveStatus.value = 'offline'
    waiting.value = [{ studentId: 's2', status: 'absent', notes: '' }]
    again()
    expect(screen.getAllByText(/You're offline/)).toHaveLength(1)
    expect(navigate).not.toHaveBeenCalled()
    online.value = true
    saveStatus.value = 'saved'
    waiting.value = null
    records.value = [
      { studentId: 's1', status: 'present' },
      { studentId: 's2', status: 'absent' },
    ]
    again()
    const last = navigate.mock.calls.at(-1)?.[0] as { search: (prev: object) => object }
    expect(last.search({})).toEqual({ saved: 1 })
  })

  it('never shows the saved page over a save still waiting on this device', async () => {
    records.value = savedDay
    search.value = { saved: 1 }
    waiting.value = [{ studentId: 's2', status: 'excused', notes: '', excuseReason: 'sick' }]
    show()
    expect(await screen.findAllByRole('button', { name: /^Save/ })).not.toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Add reason' })).not.toBeInTheDocument()
  })

  it('switched off, the address goes to the attendance step everyone has today', () => {
    switchedOn.value = false
    show()
    expect(screen.getByTestId('to')).toHaveTextContent('{"tab":"progress","mode":"attendance"}')
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull()
  })
})

describe('Take attendance: health alerts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search.value = {}
    paused.value = false
    allowed.value = true
    switchedOn.value = true
    online.value = true
    records.value = []
    waiting.value = null
    saveStatus.value = 'idle'
    leave.on = false
  })

  it('names each student on the roll with an alert, marks the seat, and leaves other students out', async () => {
    healthAlerts.mockResolvedValue([
      { studentId: 's1', alert: "Asthma · inhaler in the nurse's room", source: 'nurse' },
      { studentId: 'elsewhere', alert: 'Peanuts', source: 'record' },
    ])
    show()
    expect(await screen.findByRole('note')).toHaveTextContent("Ethan Carter · Asthma · inhaler in the nurse's room")
    expect(screen.queryByText(/Peanuts/)).toBeNull()
    expect(screen.getAllByRole('button', { name: /^Ethan Carter.*Alert/ }).length).toBeGreaterThan(0)
  })

  it('says the alerts did not load, never nothing, and reads again on Try again', async () => {
    healthAlerts.mockRejectedValueOnce(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
    healthAlerts.mockResolvedValue([{ studentId: 's2', alert: 'Bee stings', source: 'nurse' }])
    show()
    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent("Health alerts didn't load. Some students may have one.")
    await userEvent.click(within(note).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByRole('note')).toHaveTextContent('Simon Myers · Bee stings'))
  })

  it('says it is still loading, and shows no line when nobody has an alert', async () => {
    let answer: (items: []) => void = () => undefined
    healthAlerts.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    show()
    expect(await screen.findByText('Loading health alerts…')).toBeInTheDocument()
    answer([])
    await waitFor(() => expect(screen.queryByText('Loading health alerts…')).toBeNull())
    expect(screen.queryByRole('note')).toBeNull()
  })
})

describe('Take attendance in a Bikram Sambat school', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    calendarSystem.value = 'bikram_sambat'
    switchedOn.value = true
    allowed.value = true
    search.value = { day: '2027-02-09', saved: 1 }
    records.value = [{ studentId: 's1', status: 'present', version: 1, updatedAt: '2027-02-09T16:44:00Z' }]
  })
  afterEach(() => {
    calendarSystem.value = 'gregorian'
  })

  it('writes the day in BS and opens the BS month, days ahead closed', async () => {
    show()
    expect(screen.getByText(/26 Magh 2083 · Feb 9/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Day: Tuesday, 26 Magh. Choose another day' }))
    const dialog = screen.getByRole('dialog', { name: 'Choose a day' })
    expect(within(dialog).getByText('Magh 2083')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: /28 Magh 2083.*not yet/ })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: /25 Magh 2083.*no school/ })).toBeDisabled()
    // Saturday, which the school's week does not teach.
    expect(within(dialog).getByRole('button', { name: /23 Magh 2083.*no school/ })).toBeDisabled()
    await userEvent.click(within(dialog).getByRole('button', { name: /22 Magh 2083/ }))
    expect(navigate.mock.calls.at(-1)?.[0].search({})).toEqual({ day: '2027-02-05', saved: 1 })
  })
})
