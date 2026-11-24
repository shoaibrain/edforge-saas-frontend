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
let records: Array<{ studentId: string; status: string; excuseReason?: string; notes?: string }> = []
let calendarDay: { isInstructionalDay: boolean; calendarEvents?: Array<{ description?: string; eventType: string }> } | null = { isInstructionalDay: true }
let locks: Array<{ studentId: string; lockedBySectionId: string; lockedBySectionName?: string; status: string }> = []

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({
    isLoading: false,
    data: {
      students: [
        { studentId: 's1', studentName: 'Aafrin Khatun', studentNumber: 'S-019' },
        { studentId: 's2', studentName: 'Bikash Gurung', studentNumber: 'S-226' },
        { studentId: 's3', studentName: 'Chandan Gurung', studentNumber: 'S-207' },
      ],
    },
  }),
}))
vi.mock('../../../../../hooks/useSectionAttendance', () => ({
  useSectionAttendanceRecords: () => ({ isLoading: false, data: records }),
  useRecordBulkSectionAttendance: () => ({ mutateAsync: vi.fn() }),
  useClearSectionAttendance: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../../../hooks/useAttendance', () => ({
  useCalendarDate: () => ({ data: calendarDay }),
  useAttendancePolicy: () => ({ data: { effectiveMode: 'daily_presence' } }),
  usePresenceLocks: () => ({ data: { locks } }),
}))
vi.mock('../../../../../hooks/useOfflineAttendance', () => ({
  useOfflineAttendance: () => ({ saveStatus: 'idle', isOnline: true, persistLocally, save }),
}))

const section = { sectionId: 'sec-1', schoolId: SCHOOL } as SectionResponseDto

function Harness({ day = '2026-11-18', canTake = true, closed = false }: { day?: string; canTake?: boolean; closed?: boolean }) {
  const { t } = useAcademicsI18n()
  return <TakeAttendanceStep section={section} schoolId={SCHOOL} day={day} today="2026-11-18" calendar="gregorian" canTake={canTake} closed={closed} onBack={vi.fn()} onDay={vi.fn()} t={t} />
}

const row = (name: string) => screen.getByRole('radiogroup', { name: `Attendance for ${name}` })

describe('TakeAttendanceStep', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    records = []
    calendarDay = { isInstructionalDay: true }
    locks = []
  })

  it('reads only for a closed classroom, and says why', () => {
    records = [{ studentId: 's1', status: 'present' }]
    render(<Harness closed />)
    expect(screen.getByText("This classroom is closed. You can see this day's attendance; it can't change.")).toBeInTheDocument()
    expect(screen.queryByText(/needs the attendance permission/)).not.toBeInTheDocument()
    expect(within(row('Bikash Gurung')).getByRole('radio', { name: 'Present' })).toBeDisabled()
    expect(within(row('Aafrin Khatun')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByRole('button', { name: 'Present' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
  })

  it('marks the students shown, then saves only the marked rows', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole('searchbox', { name: 'Search students' }), 'gurung')
    await user.click(screen.getByRole('button', { name: 'Present' }))
    await user.clear(screen.getByRole('searchbox', { name: 'Search students' }))
    expect(within(row('Bikash Gurung')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(within(row('Aafrin Khatun')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'false')
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(persistLocally).toHaveBeenCalledWith([
      { studentId: 's2', status: 'present', notes: '', excuseReason: undefined },
      { studentId: 's3', status: 'present', notes: '', excuseReason: undefined },
    ])
    expect(save).toHaveBeenCalled()
  })

  it('takes P/A/T keys on a row and asks for a reason before saving an absence', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    within(row('Aafrin Khatun')).getByRole('radio', { name: 'Present' }).focus()
    await user.keyboard('a')
    expect(within(row('Aafrin Khatun')).getByRole('radio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('Needs a reason')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    expect(persistLocally).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '1 needs a reason' })).toBeInTheDocument()
    await user.keyboard('{ArrowDown}t')
    expect(within(row('Bikash Gurung')).getByRole('radio', { name: 'Tardy' })).toHaveAttribute('aria-checked', 'true')
  })

  it('holds presence for a row another classroom locked, but allows Tardy', async () => {
    locks = [{ studentId: 's2', lockedBySectionId: 'other', lockedBySectionName: 'Science 7A', status: 'present' }]
    const user = userEvent.setup()
    render(<Harness />)
    expect(screen.getByText('Bikash Gurung is already marked attending in Science 7A today. Only Tardy or Excused can change here.')).toBeInTheDocument()
    expect(within(row('Bikash Gurung')).getByRole('radio', { name: 'Present' })).toBeDisabled()
    await user.click(within(row('Bikash Gurung')).getByRole('radio', { name: 'Tardy' }))
    expect(within(row('Bikash Gurung')).getByRole('radio', { name: 'Tardy' })).toHaveAttribute('aria-checked', 'true')
  })

  it('corrects a past day: badges changes and counts them on the button', async () => {
    records = [{ studentId: 's1', status: 'present' }, { studentId: 's2', status: 'present' }, { studentId: 's3', status: 'present' }]
    const user = userEvent.setup()
    render(<Harness day="2026-11-17" />)
    expect(screen.getByRole('heading', { name: /Correct attendance/ })).toBeInTheDocument()
    await user.click(within(row('Chandan Gurung')).getByRole('radio', { name: 'Tardy' }))
    expect(screen.getByText('Changed')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save 1 correction' }))
    expect(persistLocally).toHaveBeenCalledWith([{ studentId: 's3', status: 'late', notes: '', excuseReason: undefined }])
  })

  it('reads only on a day the calendar marks off', () => {
    calendarDay = { isInstructionalDay: false, calendarEvents: [{ description: 'Tihar', eventType: 'holiday' }] }
    render(<Harness />)
    expect(screen.getByText('Not a school day.')).toBeInTheDocument()
    expect(screen.getByText('Tihar')).toBeInTheDocument()
    expect(within(row('Aafrin Khatun')).getByRole('radio', { name: 'Present' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Present' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
  })
})
