import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NewPost } from '../NewPost'
import { postTitle } from '../postTitle'

const state = { onStaff: false, leads: false, noticesOn: true, teachersWrite: false, asked: undefined as 'homework' | 'notice' | undefined }
const create = vi.fn(async () => ({}))
const notice = vi.fn(async () => ({}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({ post: state.asked }) }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: state.leads }), useIsTenantAdmin: () => false }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: (k: string) => (k === 'acadTeacherNotices' ? state.teachersWrite : state.noticesOn) }))
vi.mock('../../../../hooks/useClassroomStaffWrite', () => ({ useClassroomStaffWrite: () => () => state.onStaff }))
vi.mock('@edforge/api-client/hooks', () => ({ useCreateNotice: () => ({ mutateAsync: notice }) }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => undefined }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'bikram_sambat', timezone: 'Asia/Kathmandu' } }) }))
const dateField = vi.hoisted(() => vi.fn(() => null))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), DateInput: dateField }))
vi.mock('../../../../services/academics.service', () => ({ createClassworkItem: (...a: unknown[]) => create(...(a as [])) }))

const section = { sectionId: 'sec-1', sectionName: 'Grade 8 B', courseName: 'Math', currentEnrollment: 17 } as never

const page = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NewPost section={section} schoolId="sch" />
    </QueryClientProvider>,
  )

const write = (text: string) => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: /post/i }))
}

describe('a new post in a classroom', () => {
  beforeEach(() => {
    state.onStaff = false
    state.leads = false
    state.teachersWrite = false
    state.asked = undefined
    create.mockClear()
    notice.mockClear()
  })

  it('sends a teacher’s homework as published classwork', async () => {
    state.onStaff = true
    page()
    write('Read chapter 7. Bring three questions.')
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ type: 'assignment', status: 'published', title: 'Read chapter 7', sectionId: 'sec-1' })))
    expect(notice).not.toHaveBeenCalled()
  })

  it('sends a leader’s words as a notice to this classroom’s families', async () => {
    state.leads = true
    page()
    write('No school on Friday.')
    await waitFor(() => expect(notice).toHaveBeenCalledWith(expect.objectContaining({ audience: 'families', sectionIds: ['sec-1'], publish: true })))
    expect(create).not.toHaveBeenCalled()
  })

  it('lets a teacher write to their class’s families only where the school allows it', async () => {
    state.onStaff = true
    state.asked = 'notice'
    state.teachersWrite = true
    page()
    write('Bring a ruler tomorrow.')
    await waitFor(() => expect(notice).toHaveBeenCalledWith(expect.objectContaining({ audience: 'families', sectionIds: ['sec-1'] })))
    expect(create).not.toHaveBeenCalled()
  })

  it('asks for the due date in the school’s calendar, under a kind the writer can see', () => {
    state.onStaff = true
    page()
    expect(screen.getByRole('radio', { name: /homework/i })).toBeInTheDocument()
    expect(dateField).toHaveBeenCalledWith(expect.objectContaining({ calendarSystem: 'bikram_sambat' }), undefined)
  })

  it('offers no post to someone the server would refuse', () => {
    page()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('opens on the kind the shortcut named', async () => {
    state.onStaff = true
    state.leads = true
    state.asked = 'notice'
    page()
    write('Picture day is Monday.')
    await waitFor(() => expect(notice).toHaveBeenCalled())
    expect(create).not.toHaveBeenCalled()
  })

  it('posts nothing while the message is empty', () => {
    state.onStaff = true
    page()
    fireEvent.click(screen.getByRole('button', { name: /post/i }))
    expect(create).not.toHaveBeenCalled()
  })
})

describe('postTitle', () => {
  it('takes the first sentence and cuts a long one', () => {
    expect(postTitle('Read chapter 7.\nThen rest.')).toBe('Read chapter 7')
    expect(postTitle('a'.repeat(100))).toHaveLength(80)
  })
})
