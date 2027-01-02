import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ClassStream } from '../ClassStream'

const post = (o: object) => ({ kind: 'classwork', postId: 'p1', title: 'Read chapter 7', postedAt: '2027-02-10T15:00:00Z', authorId: 'u-admin', commentsOpen: false, commentCount: 0, canComment: false, ...o })
const rows: object[] = []
vi.mock('@edforge/api-client/hooks', async (orig) => ({ ...(await orig<object>()), usePostComments: () => ({ rows: [] }), useAddComment: () => ({}) }))

vi.mock('../useClassFeed', () => ({ useClassFeed: () => ({ state: 'ready', posts: rows.map((r) => ({ ...r, sectionId: 'sec-1' })), partial: false, hasMore: false, loadingMore: false, loadMore: vi.fn(), refetch: vi.fn() }) }))
vi.mock('@edforge/api-client/features', () => ({ useFeature: () => false }))
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({}) }))

const page = () => render(<ClassStream schoolId="sch" sectionId="sec-1" teacher={{ courseName: 'Math' }} />)

describe('comments under a post, for staff', () => {
  it('keeps the box where there are comments to answer', () => {
    rows.splice(0, rows.length, post({ commentsOpen: true, commentCount: 2, canComment: true }))
    page()
    expect(screen.getByRole('textbox', { name: 'classroom.comment' })).toBeInTheDocument()
  })

  it('shows no box under a post nobody has commented on, as drawn', () => {
    rows.splice(0, rows.length, post({ commentsOpen: true, commentCount: 0, canComment: true }))
    page()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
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
