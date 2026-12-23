/// <reference types="@testing-library/jest-dom" />
/**
 * Take attendance (place take-attendance, locked screen academics-classes-rollcall):
 * roles, the one-tap full class, a tap for absent, Save through the offline
 * queue, and Cancel asking only when marks would be lost (Academics 22, T-2).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const allowed = vi.hoisted(() => ({ value: true }))
const navigate = vi.hoisted(() => vi.fn())
const persistLocally = vi.hoisted(() => vi.fn())
const save = vi.hoisted(() => vi.fn(() => Promise.resolve()))
const section = { sectionId: 'sec-8b', schoolId: 'school-1', sectionName: 'Grade 8 B' }

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => ({}), useParams: () => ({ sectionId: 'sec-8b' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), useSchoolToday: () => '2027-02-10' }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('@edforge/abac', () => ({ usePermission: () => allowed.value, useAcadFlag: () => false }))
vi.mock('../../../hooks/useSections', () => ({
  useSection: () => ({ data: section, isError: false, refetch: vi.fn() }),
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
vi.mock('../../../hooks/useSectionAttendance', () => ({
  useSectionAttendanceRecords: () => ({ isLoading: false, isError: false, data: [], refetch: vi.fn() }),
  useRecordBulkSectionAttendance: () => ({ mutateAsync: vi.fn() }),
  useClearSectionAttendance: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../hooks/useAttendance', () => ({
  useCalendarDate: () => ({ data: { isInstructionalDay: true } }),
  useAttendancePolicy: () => ({ data: { effectiveMode: 'section' } }),
  usePresenceLocks: () => ({ data: { locks: [] } }),
}))
vi.mock('../../../hooks/useOfflineAttendance', () => ({
  useOfflineAttendance: () => ({ saveStatus: 'idle', isOnline: true, persistLocally, save, keepDraft: vi.fn(), dropDraft: vi.fn(), clearSaved: vi.fn(), draft: null, refusal: null }),
}))

import { TakeAttendancePage } from '../$sectionId.attendance'

describe('Take attendance', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    allowed.value = true
  })

  it("refuses a role that can't take attendance, in the locked screen's words", () => {
    allowed.value = false
    render(<TakeAttendancePage />)
    expect(screen.getByRole('heading', { level: 2, name: "Attendance is for the class's teachers" })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save attendance' })).toBeNull()
  })

  it('names the class and the day, and starts everyone here so a full class is one Save', async () => {
    render(<TakeAttendancePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Grade 8 B attendance' })).toBeInTheDocument()
    expect(screen.getByText(/2 students/)).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    expect(persistLocally).toHaveBeenCalledWith([
      expect.objectContaining({ studentId: 's1', status: 'present' }),
      expect.objectContaining({ studentId: 's2', status: 'present' }),
    ])
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('a tap marks a student absent, and Save sends that mark', async () => {
    render(<TakeAttendancePage />)
    await userEvent.click(screen.getAllByRole('button', { name: /^Simon Myers/ })[0])
    await userEvent.click(screen.getAllByRole('button', { name: 'Save attendance' })[0])
    expect(persistLocally).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ studentId: 's2', status: 'absent' })]))
  })

  it('Cancel leaves at once when nothing would be lost', async () => {
    render(<TakeAttendancePage />)
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/classrooms/$sectionId', params: { sectionId: 'sec-8b' } }))
    expect(screen.queryByText('Leave without saving?')).toBeNull()
  })

  it('Cancel asks, naming the marks, when they would be lost; Keep marking stays', async () => {
    render(<TakeAttendancePage />)
    await userEvent.click(screen.getAllByRole('button', { name: /^Simon Myers/ })[0])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Leave without saving?')).toBeInTheDocument()
    expect(screen.getByText("You marked Simon Myers absent. Nothing is saved yet, and parents aren't told.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Keep marking' }))
    expect(navigate).not.toHaveBeenCalled()
  })
})
