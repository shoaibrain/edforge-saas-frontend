/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../../lib/i18n'
import { TakeAttendanceStep } from '../TakeAttendanceStep'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const persistLocally = vi.fn()
const save = vi.fn(() => Promise.resolve())
let records: Array<{ studentId: string; status: string; excuseReason?: string; notes?: string; version?: number }> = []
let calendarDay: { isInstructionalDay: boolean; calendarEvents?: Array<{ description?: string; eventType: string }> } | null = { isInstructionalDay: true }
let refusal: unknown = null
let kept: Array<Record<string, unknown>> | null = null
const THREE = [
  { studentId: 's1', studentName: 'Abby Kent', studentNumber: 'S-141' },
  { studentId: 's2', studentName: 'Ben Garner', studentNumber: 'S-174' },
  { studentId: 's3', studentName: 'Cole Garner', studentNumber: 'S-169' },
]
let rosterStudents: Array<{ studentId: string; studentName: string; studentNumber: string }> = THREE
let recordsRead: { isError?: boolean; missing?: boolean } = {}
const refetch = vi.fn()
let locks: Array<{ studentId: string; lockedBySectionId: string; lockedBySectionName?: string; status: string }> = []

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }) }))
const rosterArgs = vi.hoisted(() => vi.fn())
vi.mock('../../../../../hooks/useSections', () => ({
  useSectionRoster: (args: unknown) => (rosterArgs(args), { isLoading: false, data: { students: rosterStudents }, refetch }),
}))
vi.mock('../../../../../hooks/useSectionAttendance', () => ({
  useSectionAttendanceRecords: () => ({ isLoading: false, isError: !!recordsRead.isError, data: recordsRead.missing ? undefined : records, refetch }),
  useRecordBulkSectionAttendance: () => ({ mutateAsync: vi.fn() }),
  useClearSectionAttendance: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../../../hooks/useAttendance', () => ({
  useCalendarDate: () => ({ data: calendarDay }),
  useAttendancePolicy: () => ({ data: { effectiveMode: 'daily_presence' } }),
  usePresenceLocks: () => ({ data: { locks } }),
}))
vi.mock('../../../../../hooks/useOfflineAttendance', () => ({
  useOfflineAttendance: () => ({ saveStatus: 'idle', isOnline: true, persistLocally, save, keepDraft: vi.fn(), dropDraft: vi.fn(), clearSaved: vi.fn(), draft: kept, refusal }),
}))

const section = { sectionId: 'sec-1', schoolId: SCHOOL } as SectionResponseDto

function Harness({ day = '2026-11-18', canTake = true, closed = false, onBack = vi.fn(), leaveOf }: { day?: string; canTake?: boolean; closed?: boolean; onBack?: () => void; leaveOf?: (id: string) => string | undefined }) {
  const { t } = useAcademicsI18n()
  return <TakeAttendanceStep section={section} schoolId={SCHOOL} day={day} today="2026-11-18" calendar="gregorian" canTake={canTake} closed={closed} onBack={onBack} leaveOf={leaveOf} onDay={vi.fn()} t={t} />
}

const row = (name: string) => screen.getByRole('radiogroup', { name: `Attendance for ${name}` })

describe('TakeAttendanceStep', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    records = []
    calendarDay = { isInstructionalDay: true }
    locks = []
    refusal = null
    kept = null
    rosterStudents = THREE
    recordsRead = {}
  })

  it('says a child’s leave beside the name and leaves the mark alone', () => {
    render(<Harness leaveOf={(id) => (id === 's2' ? 'Leave approved' : undefined)} />)
    expect(within(row('Ben Garner').closest<HTMLElement>('[data-roll-row]')!).getByText('Leave approved')).toBeInTheDocument()
    expect(within(row('Ben Garner')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getAllByText('Leave approved')).toHaveLength(1)
  })

  it('reads the classroom as it was on the day being marked, not today', () => {
    render(<Harness day="2026-11-12" />)
    expect(rosterArgs).toHaveBeenCalledWith(expect.objectContaining({ sectionId: 'sec-1', schoolId: SCHOOL, date: '2026-11-12' }))
  })

  it('reads only for a closed classroom, and says why', () => {
    records = [{ studentId: 's1', status: 'present' }]
    render(<Harness closed />)
    expect(screen.getByText("This classroom is closed. You can see this day's attendance; it can't change.")).toBeInTheDocument()
    expect(screen.queryByText(/needs the attendance permission/)).not.toBeInTheDocument()
    expect(within(row('Ben Garner')).getByRole('radio', { name: 'Present' })).toBeDisabled()
    expect(within(row('Abby Kent')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('button', { name: 'Present' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
  })

  it('starts everyone present and saves the whole class in one go', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    for (const name of ['Abby Kent', 'Ben Garner', 'Cole Garner']) {
      expect(within(row(name)).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    }
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(persistLocally).toHaveBeenCalledWith([
      { studentId: 's1', status: 'present', notes: '', excuseReason: undefined, expectedVersion: 0 },
      { studentId: 's2', status: 'present', notes: '', excuseReason: undefined, expectedVersion: 0 },
      { studentId: 's3', status: 'present', notes: '', excuseReason: undefined, expectedVersion: 0 },
    ])
    expect(save).toHaveBeenCalled()
  })

  it('leaves an untouched day without asking, and counts only the marks the teacher made', async () => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    render(<Harness onBack={onBack} />)
    await user.click(screen.getAllByRole('button')[0]!)
    expect(onBack).toHaveBeenCalledTimes(1)
    await user.click(within(row('Ben Garner')).getByRole('radio', { name: 'Late' }))
    await user.click(screen.getAllByRole('button')[0]!)
    expect(screen.getByText('1 change will be lost.')).toBeInTheDocument()
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('blocks Save and mark-all while the saved marks could not be read, and offers a retry', async () => {
    const user = userEvent.setup()
    recordsRead = { isError: true, missing: true }
    render(<Harness />)
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this day's attendance in full")
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('blocks Save when a later read of the marks fails, even with an earlier copy on screen', () => {
    records = [{ studentId: 's1', status: 'absent', excuseReason: 'sick' }]
    recordsRead = { isError: true }
    render(<Harness />)
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More actions' })).toBeNull()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(save).not.toHaveBeenCalled()
  })

  it('shows every saved mark of a 120-student roll, exceptions after row 100 included', () => {
    rosterStudents = Array.from({ length: 120 }, (_, i) => ({ studentId: `st${i + 1}`, studentName: `Student ${String(i + 1).padStart(3, '0')}`, studentNumber: `N-${i + 1}` }))
    records = rosterStudents.map((r, i) => ({ studentId: r.studentId, status: i + 1 === 105 ? 'absent' : i + 1 === 118 ? 'late' : 'present', excuseReason: i + 1 === 105 ? 'sick' : undefined, notes: '' }))
    render(<Harness />)
    expect(screen.getAllByText(/118 present · 1 absent · 1 late/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says why when the server refuses students who were not in the classroom that day', () => {
    refusal = { response: { status: 409, data: { statusCode: 409, code: 'ATTENDANCE_STUDENT_NOT_ON_ROSTER', message: 'not on roster' } } }
    render(<Harness />)
    expect(screen.getByText(/some of these students weren't in this classroom that day/)).toBeInTheDocument()
  })

  it('says the day takes no roll call when the server refuses the date', () => {
    refusal = { response: { status: 400, data: { statusCode: 400, code: 'DATE_NOT_INSTRUCTIONAL', message: 'not instructional' } } }
    render(<Harness />)
    expect(screen.getByText("No attendance that day: it isn't a school day.")).toBeInTheDocument()
  })

  it('shows its own save as saved, not as someone else\'s, once the server returns it', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<Harness />)
    await user.click(within(row('Ben Garner')).getByRole('radio', { name: 'Late' }))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(save).toHaveBeenCalled()
    records = [
      { studentId: 's1', status: 'present', notes: '' },
      { studentId: 's2', status: 'late', notes: '' },
      { studentId: 's3', status: 'present', notes: '' },
    ]
    rerender(<Harness />)
    expect(screen.queryByText(/Someone else saved this day/)).not.toBeInTheDocument()
    expect(screen.getByText(/2 present · 0 absent · 1 late$/)).toBeInTheDocument()
  })

  it('clears all marks from the head menu, then marks everyone present again', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'More actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Clear all marks' }))
    expect(within(row('Ben Garner')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('0 present · 0 absent · 0 late · 3 not marked')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'More actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Mark everyone present' }))
    expect(screen.getByText('3 present · 0 absent · 0 late')).toBeInTheDocument()
  })

  it('takes P/A/L keys on a row and saves an absence without a reason', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    within(row('Abby Kent')).getByRole('radio', { name: 'Present' }).focus()
    await user.keyboard('a')
    expect(within(row('Abby Kent')).getByRole('radio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByText('Needs a reason')).not.toBeInTheDocument()
    await user.keyboard('{ArrowDown}l')
    expect(within(row('Ben Garner')).getByRole('radio', { name: 'Late' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(persistLocally).toHaveBeenCalledTimes(1)
  })

  it('a row another class marked takes this class\'s own mark (edforge#1748)', async () => {
    locks = [{ studentId: 's2', lockedBySectionId: 'other', lockedBySectionName: 'Science 7A', status: 'present' }]
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByText("Ben Garner is already marked attending in Science 7A today. You can still record this class's own mark.")).toBeInTheDocument()
    expect(within(row('Ben Garner')).getByRole('radio', { name: 'Present' })).toBeEnabled()
    await user.click(within(row('Ben Garner')).getByRole('radio', { name: 'Absent' }))
    expect(within(row('Ben Garner')).getByRole('radio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
  })

  it('corrects a past day: badges changes, counts them on the button, and sends the version it loaded', async () => {
    records = [{ studentId: 's1', status: 'present' }, { studentId: 's2', status: 'present' }, { studentId: 's3', status: 'present', version: 4 }]
    const user = userEvent.setup()
    render(<Harness day="2026-11-17" />)
    expect(screen.getByRole('heading', { name: /Correct attendance/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: "Change this day's attendance" }))
    await user.click(within(row('Cole Garner')).getByRole('radio', { name: 'Late' }))
    expect(screen.getByText('Changed')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save 1 correction' }))
    expect(persistLocally).toHaveBeenCalledWith([{ studentId: 's3', status: 'late', notes: '', excuseReason: undefined, expectedVersion: 4 }])
  })

  it('reads a stored tardy mark as late', () => {
    records = [{ studentId: 's1', status: 'tardy' }]
    render(<Harness day="2026-11-17" />)
    expect(screen.queryByText(/attendance\.status/)).not.toBeInTheDocument()
    expect(within(row('Abby Kent')).getByRole('radio', { name: 'Late' })).toHaveAttribute('aria-checked', 'true')
  })

  it('reads only on a day the calendar marks off', () => {
    calendarDay = { isInstructionalDay: false, calendarEvents: [{ description: 'Tihar', eventType: 'holiday' }] }
    render(<Harness />)
    expect(screen.getByText('Not a school day.')).toBeInTheDocument()
    expect(screen.getByText('Tihar')).toBeInTheDocument()
    expect(within(row('Abby Kent')).getByRole('radio', { name: 'Present' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Present' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
  })

  it('does not show Saved header when only part of the roster has server marks (#1139)', () => {
    records = [{ studentId: 's1', status: 'present' }]
    render(<Harness />)
    expect(screen.queryByRole('button', { name: /Change this day's attendance/ })).not.toBeInTheDocument()
  })

  it("shows what someone else marked, and writes over it only when told to", async () => {
    const user = userEvent.setup()
    records = [{ studentId: 's1', status: 'present', version: 1 }, { studentId: 's2', status: 'present', version: 1 }, { studentId: 's3', status: 'present', version: 1 }]
    const { rerender } = render(<Harness />)
    await user.click(screen.getByRole('button', { name: /change/i }))
    await user.click(within(row('Ben Garner')).getByRole('radio', { name: 'Late' }))
    records = [records[0], { studentId: 's2', status: 'absent', version: 2 }, records[2]]
    rerender(<Harness />)
    expect(screen.getByText('Ben Garner: now Absent, yours Late.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Save (attendance|\d)/ })).toBeDisabled()
    expect(persistLocally).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Save mine' }))
    expect(persistLocally).toHaveBeenCalledWith([expect.objectContaining({ studentId: 's2', status: 'late', expectedVersion: 2 })])
  })

  it('still says someone else saved when a tap comes back after a reload', () => {
    records = [{ studentId: 's1', status: 'present', version: 1 }, { studentId: 's2', status: 'absent', version: 2 }, { studentId: 's3', status: 'present', version: 1 }]
    kept = [{ studentId: 's2', status: 'late', notes: '', expectedVersion: 1 }]
    render(<Harness />)
    expect(screen.getByText('Ben Garner: now Absent, yours Late.')).toBeInTheDocument()
  })

})
