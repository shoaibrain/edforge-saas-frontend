import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TeacherPage } from '../TeacherPage'

const may = vi.hoisted(() => ({ post: false }))
vi.mock('@edforge/abac', () => ({ useAcadFlag: () => false, usePermissionCheck: () => () => may.post }))
vi.mock('@edforge/config/dock-place', () => ({ useFramePage: vi.fn() }))
const inbox = vi.hoisted(() => ({ items: [] as unknown[], unavailable: [] as string[], refetch: vi.fn() }))
vi.mock('@edforge/api-client/hooks', () => ({ useSchoolDocuments: () => ({ data: { items: [] } }), useApprovalsInbox: () => ({ data: { items: inbox.items, unavailable: inbox.unavailable }, refetch: inbox.refetch }), useStudentRecord: () => ({}) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => true }))
vi.mock('@edforge/api-client/save-queue', () => ({ enqueueSave: vi.fn(), queuedSaves: () => [], registerSaveHandler: () => {}, useWaitingSaves: () => [], retrySave: vi.fn(), discardSave: vi.fn() }))
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../PageTitle', () => ({ PageTitle: () => null }))
vi.mock('../../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserProfile: () => ({ data: undefined }) }))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../useTermName', () => ({ useTermName: () => undefined }))
vi.mock('../NoSchool', () => ({ NoSchool: () => <p>No school today</p> }))
vi.mock('../useComingUp', () => ({ useComingUp: () => ({ state: 'loading' }) }))
const HOMEROOM = {
  state: 'ready' as const,
  noClasses: false,
  view: { card: null, bell: null, day: null, unmarked: [] },
  homeroom: { sectionId: 'home', view: { title: 'Your class, 8 B', summary: 'Everyone is in.', rows: [], foot: '17 students' } },
  context: { grades: new Set(), periodAt: () => undefined },
}
const today = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('../useTeacherToday', () => ({ useTeacherToday: () => today.value ?? HOMEROOM }))

describe('a homeroom teacher with no lessons today', () => {
  it('keeps their class and draws no day list', () => {
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('Your class, 8 B')).toBeInTheDocument()
    expect(screen.queryByText('Your day')).not.toBeInTheDocument()
  })
})

describe('a teacher nobody has given a class yet', () => {
  it.each(['ready', 'no-school'])('is told so, not shown a blank page (%s)', (state) => {
    today.value = { state, noClasses: true, view: { card: null, bell: null, day: null }, homeroom: null, context: { grades: new Set(), periodAt: () => undefined } }
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('You have no classes yet')).toBeInTheDocument()
    expect(screen.queryByText(/outside class/)).not.toBeInTheDocument()
    today.value = null
  })
})

describe('a teacher on a closed day', () => {
  it('is told there is no school, not shown a blank page', () => {
    may.post = true
    today.value = { state: 'no-school', noClasses: false, homeroom: { sectionId: 'home', name: '8 B' }, context: { grades: new Set(), periodAt: () => undefined } }
    render(<TeacherPage schoolId="school" href={(to) => `/${to}`} />)
    expect(screen.getByText('No school today')).toBeInTheDocument()
    expect(screen.getByText('Give homework')).toBeInTheDocument()
    expect(screen.queryByText('Take attendance')).not.toBeInTheDocument()
    today.value = null
    may.post = false
  })
})

describe('a class that ended without attendance', () => {
  it('says so and offers its roll', () => {
    today.value = { ...HOMEROOM, view: { ...HOMEROOM.view, unmarked: [{ key: 'k', title: 'Grade 7 A, Mathematics: attendance isn’t taken', sub: 'Period 2 ended at 11:30 AM', sectionId: '7a' }] } }
    render(<TeacherPage schoolId="school" href={(to) => `/${to.split('#')[0]}`} />)
    expect(screen.getByText('Grade 7 A, Mathematics: attendance isn’t taken')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Take attendance' }).length).toBeGreaterThan(0)
    today.value = null
  })
})

describe('a teacher whose register couldn’t be read', () => {
  it('is told so beside the classes listed, with a way to ask again', () => {
    const retry = vi.fn()
    today.value = { ...HOMEROOM, unchecked: retry }
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText("Couldn't check which classes take attendance.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(retry).toHaveBeenCalled()
    today.value = null
  })
})

describe('a homeroom teacher with a family’s request', () => {
  it('decides it on the class card, once, in place of the child’s row', () => {
    today.value = { ...HOMEROOM, homeroom: { sectionId: 'home', view: { ...HOMEROOM.homeroom.view, summary: '1 is absent today.', rows: [{ key: 's1', studentId: 's1', name: 'Zoe Morris', sub: 'Absent' }] } } }
    inbox.items = [{ id: 'l1', kind: 'student_leave', studentLeave: { studentId: 's1', studentName: 'Zoe Morris', category: 'sick', fromDate: '2000-01-01', toDate: '2099-12-31', days: 3, requestedVia: 'guardian' }, approve: { method: 'PATCH', path: '/x' }, reject: { method: 'PATCH', path: '/x' } }]
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('1 is absent today. 1 leave request waits for you.')).toBeInTheDocument()
    // Their row became the request, which says they are away.
    expect(screen.getAllByText(/Zoe Morris/)).toHaveLength(1)
    expect(screen.getByText('Zoe Morris · Absent today')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve 3 days' })).toBeInTheDocument()
    today.value = null
    inbox.items = []
  })

  it('keeps the child’s own row when the request is for other days', () => {
    today.value = { ...HOMEROOM, homeroom: { sectionId: 'home', view: { ...HOMEROOM.homeroom.view, summary: '1 is absent today.', rows: [{ key: 's1', studentId: 's1', name: 'Zoe Morris', sub: 'Absent, no note yet', warning: true }] } } }
    inbox.items = [{ id: 'l1', kind: 'student_leave', studentLeave: { studentId: 's1', studentName: 'Zoe Morris', category: 'family', fromDate: '2099-03-01', toDate: '2099-03-02', days: 2, requestedVia: 'guardian' }, approve: { method: 'PATCH', path: '/x' }, reject: { method: 'PATCH', path: '/x' } }]
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('Absent, no note yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Approve 2 days' })).toBeInTheDocument()
    today.value = null
    inbox.items = []
  })
})

describe('a teacher whose attendance couldn’t be read', () => {
  it('is told which part, with a way to ask again', () => {
    const retry = vi.fn()
    today.value = { ...HOMEROOM, attendanceFailed: retry }
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText("Couldn't load attendance.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(retry).toHaveBeenCalled()
    today.value = null
  })
})

describe('Give homework', () => {
  const card = { eyebrow: 'Next', title: 'Grade 9 B, Math', line: '11:00 AM', sectionId: '9b', takeAttendance: false }
  it.each([true, false])('is offered, opening a new post, only to someone who may write one (%s)', (post) => {
    may.post = post
    today.value = { ...HOMEROOM, view: { ...HOMEROOM.view, unmarked: [], card } }
    render(<TeacherPage schoolId="school" href={(to) => `/${to}`} />)
    const link = screen.queryByRole('link', { name: 'Give homework' })
    if (post) expect(link).toHaveAttribute('href', '/classroom/stream?tab=classwork&mode=new&type=assignment')
    else expect(link).not.toBeInTheDocument()
    today.value = null
    may.post = false
  })
})

describe('a homeroom teacher whose leave requests couldn’t be read', () => {
  const absent = { key: 's1', studentId: 's1', name: 'Zoe Morris', sub: 'Absent', unexplained: true }
  const homeroom = { sectionId: 'home', view: { ...HOMEROOM.homeroom.view, summary: '1 is absent today.', rows: [absent] } }
  const own = { sectionId: 'home', name: '8 B' }

  it.each(['the leave read', 'the inbox'])('is told on the child’s row and can ask again (%s)', (which) => {
    const retry = vi.fn()
    inbox.refetch.mockClear()
    inbox.unavailable = which === 'the inbox' ? ['student_leave'] : []
    today.value = { ...HOMEROOM, homeroom, ownClass: own, leaveUnread: which === 'the leave read' ? retry : undefined }
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('Absent · couldn’t check leave requests just now')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(which === 'the inbox' ? inbox.refetch : retry).toHaveBeenCalled()
    today.value = null
    inbox.unavailable = []
  })

  it('is told under the card when no row can say it', () => {
    today.value = { ...HOMEROOM, ownClass: own, leaveUnread: vi.fn() }
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('Couldn’t check leave requests just now.')).toBeInTheDocument()
    today.value = null
  })

  it('keeps the class card when its marks or roster didn’t come', () => {
    today.value = { ...HOMEROOM, homeroom: null, ownClass: own, classFailed: vi.fn(), context: { ...HOMEROOM.context, homeroom: { name: '8 B' } } }
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('Your class, 8 B')).toBeInTheDocument()
    expect(screen.getByText("Couldn't load attendance.")).toBeInTheDocument()
    today.value = null
  })
})
