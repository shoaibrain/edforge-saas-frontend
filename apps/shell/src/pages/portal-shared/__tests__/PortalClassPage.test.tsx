import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { PortalClassPage } from '../PortalClassPage'

const state = { on: true, sections: [] as unknown[], rows: [] as unknown[] }

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: 'sec-1' }),
  Navigate: ({ to }: { to: string }) => <div>to {to}</div>,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ isOn: () => state.on, status: 'ready' }) }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ activeSchoolYear: { id: 'y' } }), useSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('../../../hooks/useStudentSections', () => ({ useStudentSections: () => ({ data: state.sections, isLoading: false, isError: false }) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useClassPosts: () => ({ state: 'ready', rows: state.rows, hasMore: false, loadMore: vi.fn() }),
  usePostComments: () => ({ rows: [], hasMore: false }),
  useAddComment: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
}))

const page = () => render(<PortalClassPage studentId="s1" schoolId="sch" childName="Ethan" home="/parent-portal" />)

describe('PortalClassPage', () => {
  beforeEach(() => {
    state.on = true
    state.sections = [{ sectionId: 'sec-1', sectionName: 'Grade 8 B', courseName: 'Math', teacherName: 'Claire Greene', room: '203' }]
    state.rows = []
  })

  it('goes home while the stream is off', () => {
    state.on = false
    page()
    expect(screen.getByText('to /parent-portal')).toBeInTheDocument()
  })

  it('shows nothing of a classroom the child is not in', () => {
    state.sections = []
    page()
    expect(screen.queryByText('Grade 8 B')).not.toBeInTheDocument()
  })

  it('shows homework with its title and teacher', () => {
    state.rows = [{ kind: 'classwork', postId: 'p1', postedAt: '2027-02-10T10:31:00Z', authorId: 'u', title: 'Fractions worksheet', classwork: { type: 'assignment', dueDate: '2027-02-12' }, commentsOpen: false, canComment: false, commentCount: 0 }]
    page()
    expect(screen.getByText('Fractions worksheet')).toBeInTheDocument()
    expect(screen.getByText('Claire Greene')).toBeInTheDocument()
  })
})
