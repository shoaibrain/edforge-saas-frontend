import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ClassStream } from '../ClassStream'

const post = (o: object) => ({ kind: 'classwork', postId: 'p1', title: 'Read chapter 7', postedAt: '2027-02-10T15:00:00Z', authorId: 'u-admin', commentsOpen: false, commentCount: 0, canComment: false, ...o })
const rows: object[] = []
const { said, mutate, sendError } = vi.hoisted(() => ({ said: [] as object[], mutate: vi.fn(), sendError: { value: undefined as unknown } }))
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<object>()), usePostComments: () => ({ rows: said }), useAddComment: () => ({ mutate, isError: !!sendError.value, error: sendError.value }) }))

vi.mock('../useClassFeed', () => ({ useClassFeed: () => ({ state: 'ready', posts: rows.map((r) => ({ ...r, sectionId: 'sec-1' })), partial: false, hasMore: false, loadingMore: false, loadMore: vi.fn(), refetch: vi.fn() }) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => false }))
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({}) }))

const page = () => render(<ClassStream schoolId="sch" sectionId="sec-1" teacher={{ courseName: 'Math' }} />)

describe('comments under a post, for staff', () => {
  const student = { commentId: 'c1', text: 'Can we use pencils?', authorName: 'Ava Hernandez', authorRole: 'Student', createdAt: '2027-02-10T17:40:00Z', mine: false }
  const staff = { commentId: 'c2', text: 'Yes, any colors.', authorName: 'Claire Greene', authorRole: 'Teacher', createdAt: '2027-02-10T17:42:00Z', mine: false }
  const guardian = { ...student, commentId: 'c3', authorName: 'A Parent', authorRole: 'Parent', text: 'Noted.' }
  const thread = (o: object = {}) => {
    said.splice(0, said.length, student, staff, guardian)
    mutate.mockReset()
    sendError.value = undefined
    rows.splice(0, rows.length, post({ commentsOpen: true, commentCount: 3, canComment: true, ...o }))
    return page()
  }
  const line = () => screen.getByRole('button', { name: /Can we use pencils/ })
  const box = () => screen.queryByRole('textbox', { name: 'classroom.answer' })

  it('shows no box at rest, and everyone else’s comment is a button', () => {
    thread()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(3)
    expect(line()).toHaveAccessibleDescription('classroom.answerOpens')
  })

  it('answers a thread that has only a parent’s comment', async () => {
    const user = userEvent.setup()
    thread()
    said.splice(0, said.length, guardian)
    rows.splice(0, rows.length, post({ commentsOpen: true, commentCount: 1, canComment: true }))
    cleanup()
    page()
    await user.click(screen.getByRole('button', { name: /Noted/ }))
    expect(box()).toHaveFocus()
  })

  it('never offers the reader their own comment', () => {
    thread()
    said.splice(0, said.length, { ...staff, mine: true })
    cleanup()
    page()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('is plain text for someone who may not comment', () => {
    thread({ canComment: false })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Can we use pencils?', { exact: false })).toBeInTheDocument()
  })

  it('opens from the keyboard with the cursor in the field, and Escape goes back to the comment', async () => {
    const user = userEvent.setup()
    thread()
    await user.tab()
    expect(line()).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(box()).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'classroom.send' })).not.toBeInTheDocument()
    await user.keyboard('Yes')
    expect(screen.getByRole('button', { name: 'classroom.send' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(box()).not.toBeInTheDocument()
    expect(line()).toHaveFocus()
  })

  it('opens and sends by touch, then puts the card back', async () => {
    const user = userEvent.setup()
    thread()
    mutate.mockImplementation((_text, o) => o.onSuccess())
    await user.pointer({ keys: '[TouchA]', target: line() })
    await user.type(box()!, 'Yes you can')
    await user.pointer({ keys: '[TouchA]', target: screen.getByRole('button', { name: 'classroom.send' }) })
    expect(mutate).toHaveBeenCalledWith('Yes you can', expect.anything())
    expect(box()).not.toBeInTheDocument()
  })

  it('keeps the words and says why when nothing answered', async () => {
    const user = userEvent.setup()
    thread()
    sendError.value = new Error('Network Error')
    await user.click(line())
    await user.type(box()!, 'Yes')
    expect(screen.getByRole('alert')).toHaveTextContent('classroom.notSent')
    expect(box()).toHaveValue('Yes')
  })
})

describe('who a classroom post is from', () => {
  it('names nobody when the server sends no name', () => {
    rows.splice(0, rows.length, post({}))
    page()
    expect(screen.getByText('Math')).toBeInTheDocument()
    expect(screen.getByText('Read chapter 7')).toBeInTheDocument()
  })

  it('says a one-message post once, not as its title too', () => {
    rows.splice(0, rows.length, post({ title: 'Read chapter 7', text: 'Read chapter 7. Bring questions.' }))
    page()
    expect(screen.queryByText('Read chapter 7')).not.toBeInTheDocument()
    expect(screen.getByText('Read chapter 7. Bring questions.')).toBeInTheDocument()
  })

  it('shows the name the server sends', () => {
    rows.splice(0, rows.length, post({ authorName: 'Rachel Bennett' }))
    page()
    expect(screen.getByText('Rachel Bennett')).toBeInTheDocument()
  })
})
