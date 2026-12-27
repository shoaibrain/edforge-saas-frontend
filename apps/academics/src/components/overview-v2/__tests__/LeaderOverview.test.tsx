import type * as DateUtils from '@edforge/date-utils'
import type * as Ui from '@edforge/ui'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { LeaderOverview } from '../LeaderOverview'

const state = vi.hoisted(() => ({ remind: vi.fn(), canRemind: true, attendanceError: null as unknown, unavailable: false, inboxFailed: false, noClasses: false, phone: false, now: '11:00', periods: [] as { endTime: string }[], sections: [] as object[] }))
const read = vi.hoisted(() => <T,>(data: T) => ({ data, error: null, isError: false, isLoading: false, isSuccess: true, refetch: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/ui', async (actual) => ({ ...(await actual<typeof Ui>()), useIsPhone: () => state.phone }))
vi.mock('@edforge/abac', () => ({ usePermission: () => true }))
vi.mock('@edforge/date-utils', async (actual) => ({ ...(await actual<typeof DateUtils>()), useSchoolToday: () => '2027-02-10', useSchoolSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => state.canRemind }))
vi.mock('@edforge/api-client/hooks', () => ({
  useApprovalsInbox: () => (state.inboxFailed ? { ...read(undefined), state: 'failed' } : read({ items: [{ kind: 'results_publish', id: 'x1', title: 'Publish results: Unit test 2' }] })),
  figureValue: () => 0,
  useStudentsEnrolled: () => ({ state: 'ready' }),
  useInquirySummary: () => read({ byStage: { new: 3, admitted: 2 }, oldestOpenCreatedOn: '2027-02-06' }),
  useRemindAttendance: () => ({ mutate: state.remind, isPending: false }),
}))
vi.mock('../../school/classrooms/usePhoneClasses', () => ({ usePhoneClasses: () => ({ sections: state.unavailable ? [] : state.sections, loading: false, error: false }) }))
vi.mock('../../../hooks/useSchoolDays', () => ({ useSchoolDays: () => ({ hours: null }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../hooks/useAttendance', () => ({
  useAttendanceOverview: () => ({
    ...read({ isInstructionalDay: true, sectionCompletion: state.unavailable ? { totalSections: 0, unavailable: true, sections: [] } : state.noClasses ? { totalSections: 0, sections: [] } : { totalSections: 2, sections: [{ sectionId: 'a', courseName: '', sectionNumber: 'A', isComplete: false }] } }),
    error: state.attendanceError,
    isError: !!state.attendanceError,
  }),
}))
vi.mock('../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => read({ yearId: 'y1' }), useGradingPeriods: () => read([{ name: 'Winter term', startDate: '2027-01-04', endDate: '2027-03-19' }]) }))
vi.mock('../../../hooks/useExams', () => ({ useYearExams: () => read({ items: [{ examId: 'x1', examName: 'Unit test 2', startDate: '2027-02-01', endDate: '2027-02-05' }] }) }))
vi.mock('../../../hooks/useExamsContext', () => ({ useExamPermissions: () => ({ view: true }) }))
vi.mock('../../../hooks/useScheduleResources', () => ({ useSchoolClassPeriods: () => read({ items: state.periods }) }))

describe('LeaderOverview', () => {
  beforeAll(async () => {
    await initI18n()
  })
  beforeEach(() => {
    state.remind.mockReset()
    state.canRemind = true
    state.attendanceError = null
    state.unavailable = false
    state.inboxFailed = false
    state.noClasses = false
    state.phone = false
    state.periods = [{ endTime: '10:15' }]
    state.sections = [{ openId: 'a', grade: '7', letter: 'A', classTeacher: 'Bella Rivera', today: 'notTaken' }, { openId: 'b', grade: '7', letter: 'B', classTeacher: null, today: 'taken' }]
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-02-10T11:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('says nothing is missing before the first period has ended', () => {
    vi.setSystemTime(new Date('2027-02-10T00:22:00Z'))
    render(<LeaderOverview />)
    expect(screen.queryByText(/taken attendance/)).not.toBeInTheDocument()
  })

  it('claims nothing missing where the school has set no time to hold a class to', () => {
    state.periods = []
    render(<LeaderOverview />)
    expect(screen.queryByText(/taken attendance/)).not.toBeInTheDocument()
  })

  it('names the class and its teacher, and reminds them for today', () => {
    render(<LeaderOverview />)
    expect(screen.getByText('7 A, Bella Rivera.')).toBeInTheDocument()
    expect(screen.getByText('Unit test 2 results are ready to publish')).toBeInTheDocument()
    expect(screen.getByText('3 enrollment applications')).toBeInTheDocument()
    expect(screen.getByText('Oldest is from Feb 6')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'School setup' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remind' }))
    expect(state.remind).toHaveBeenCalledWith({ date: '2027-02-10', sectionIds: ['a'] }, expect.anything())
  })

  it('names the class as the school does on a phone, without the teacher', () => {
    state.phone = true
    render(<LeaderOverview />)
    expect(screen.getByText('7 A')).toBeInTheDocument()
  })

  it('opens the classes where reminders are off', () => {
    state.canRemind = false
    render(<LeaderOverview />)
    expect(screen.getByRole('button', { name: 'See which' })).toBeInTheDocument()
  })

  it('claims nothing clear when attendance could not be read, and names what was not checked', () => {
    state.unavailable = true
    state.inboxFailed = true
    render(<LeaderOverview />)
    expect(screen.getByText('Today in Academics')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Couldn’t check just now: Attendance and results waiting to publish.')
    expect(screen.queryByText(/Nothing needs you/)).not.toBeInTheDocument()
  })

  it('says the day could not load rather than showing an empty one', () => {
    state.attendanceError = new Error('down')
    render(<LeaderOverview />)
    expect(screen.getByText("Today's Academics couldn't load")).toBeInTheDocument()
    expect(screen.queryByText('Needs you')).not.toBeInTheDocument()
  })

  it('offers the next first step where there are no classes, and lays out the rest on request', () => {
    state.noClasses = true
    render(<LeaderOverview />)
    expect(screen.getByText(/1 of 3 done/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add classes' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.queryByText('Add your classes')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'See all steps' }))
    expect(screen.getByText('Add your classes')).toBeInTheDocument()
    expect(screen.getByText('Bring in students')).toBeInTheDocument()
    expect(screen.queryByText('Plan your first exam')).not.toBeInTheDocument()
  })
})
