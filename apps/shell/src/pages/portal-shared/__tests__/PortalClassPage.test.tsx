import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import FamilyClassroomPage from '../FamilyClassroomPage'

const sent = vi.hoisted(() => vi.fn())
const state = { on: true, sections: [] as unknown[], rows: [] as unknown[], seenRole: '' }

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: 'sec-1' }),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ isOn: () => state.on, status: 'ready' }) }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ activeSchoolYear: { id: 'y' } }), useSettings: () => ({ timezone: 'UTC' }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (pick: (s: { activeSchoolId: string }) => unknown) => pick({ activeSchoolId: 'sch' }) }))
vi.mock('../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ children: [{ studentId: 's1', firstName: 'Ethan' }], isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../hooks/useStudentIdentity', () => ({ useStudentIdentity: () => ({ studentId: undefined, isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../lib/api', () => ({ apiGet: vi.fn(async () => state.sections) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useClassPosts: (_s: string, _x: string, access: { role: string }) => {
    state.seenRole = access.role
    return { state: 'ready', rows: state.rows, hasMore: false, loadMore: vi.fn() }
  },
  usePostComments: () => ({ rows: [], hasMore: false }),
  useAddComment: () => ({ mutate: sent, isPending: false, isError: false }),
}))

const page = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FamilyClassroomPage />
    </QueryClientProvider>,
  )

describe('a family on a classroom address', () => {
  beforeEach(() => {
    state.on = true
    state.sections = [{ sectionId: 'sec-1', sectionName: 'Grade 8 B', courseName: 'Math', teacherName: 'Claire Greene', room: '203' }]
    state.rows = [{ kind: 'classwork', postId: 'p1', postedAt: '2027-02-10T10:31:00Z', authorId: 'u', title: 'Fractions worksheet', classwork: { type: 'assignment', dueDate: '2027-02-12' }, commentsOpen: false, canComment: false, commentCount: 0 }]
  })

  it('reads the stream in the Parent role', async () => {
    page()
    expect(await screen.findByText('Fractions worksheet')).toBeInTheDocument()
    expect(screen.getByText('Grade 8 B')).toBeInTheDocument()
    expect(state.seenRole).toBe('Parent')
  })

  it('sends one comment however often Enter is pressed while it is out', async () => {
    state.rows = [{ ...(state.rows[0] as object), commentsOpen: true, canComment: true }]
    page()
    const box = await screen.findByRole('textbox')
    fireEvent.change(box, { target: { value: 'Thank you' } })
    const form = box.closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    fireEvent.submit(form)
    expect(sent).toHaveBeenCalledTimes(1)
  })

  it('names the child, teacher and room at every width', async () => {
    page()
    expect((await screen.findAllByText(/childClass · Claire Greene · classroom.room/)).length).toBe(2)
  })

  it('stays closed while the stream is off', async () => {
    state.on = false
    page()
    expect(await screen.findByRole('heading')).toBeInTheDocument()
    expect(screen.queryByText('Grade 8 B')).not.toBeInTheDocument()
  })

  it('shows nothing of a classroom no child is in', async () => {
    state.sections = []
    page()
    expect(await screen.findByRole('heading')).toBeInTheDocument()
    expect(screen.queryByText('Grade 8 B')).not.toBeInTheDocument()
  })
})
