import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TeacherPage } from '../TeacherPage'

vi.mock('@edforge/abac', () => ({ useAcadFlag: () => false }))
vi.mock('@edforge/config/dock-place', () => ({ useFramePage: vi.fn() }))
vi.mock('@edforge/api-client/hooks', () => ({ useSchoolDocuments: () => ({ data: { items: [] } }) }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../PageTitle', () => ({ PageTitle: () => null }))
vi.mock('../../../../hooks/useCurrentUserAvatar', () => ({ useCurrentUserProfile: () => ({ data: undefined }) }))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../useTermName', () => ({ useTermName: () => undefined }))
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
    today.value = null
  })
})

describe('a teacher on a closed day', () => {
  it('is told there is no school, not shown a blank page', () => {
    today.value = { state: 'no-school', noClasses: false }
    render(<TeacherPage schoolId="school" href={() => null} />)
    expect(screen.getByText('No school today')).toBeInTheDocument()
    today.value = null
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
