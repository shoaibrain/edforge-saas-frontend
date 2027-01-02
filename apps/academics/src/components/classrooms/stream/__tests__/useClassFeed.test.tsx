import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useClassFeed } from '../useClassFeed'

const get = vi.hoisted(() => vi.fn())
vi.mock('@edforge/api-client', async (orig) => ({ ...(await orig<object>()), apiGet: get }))

const post = (postId: string, postedAt: string, kind = 'notice') => ({ kind, postId, postedAt })
const refused = (status: number) => Object.assign(new Error('refused'), { response: { status, data: {} }, isAxiosError: true })

const read = (answers: Record<string, unknown>) => {
  get.mockImplementation(async (url: string) => {
    const answer = answers[url.split('/').at(-2)!]
    if (answer instanceof Error) throw answer
    return answer
  })
  const client = new QueryClient()
  return renderHook(() => useClassFeed('sch', 'home', Object.keys(answers)), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
}

describe('the posts of a whole class', () => {
  beforeEach(() => {
    get.mockReset()
  })

  it('puts the classrooms’ posts in one list, a notice to the grade once', async () => {
    const { result } = read({ home: { items: [post('n', '2027-02-09T08:00:00Z')] }, math: { items: [post('w', '2027-02-10T10:00:00Z', 'classwork'), post('n', '2027-02-09T08:00:00Z')] } })
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.posts.map((p) => p.postId)).toEqual(['w', 'n'])
    expect(result.current.partial).toBe(false)
  })

  it('leaves out a classroom the server refuses, and says so when one fails', async () => {
    const { result } = read({ home: { items: [] }, other: refused(403) })
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.partial).toBe(false)
    const failed = read({ home: { items: [] }, math: refused(400) })
    await waitFor(() => expect(failed.result.current.partial).toBe(true))
  })

  it('holds back what an unread page could still come before', async () => {
    const { result } = read({ home: { items: [post('a', '2027-02-10T00:00:00Z'), post('b', '2027-02-08T00:00:00Z')], nextCursor: 'x' }, math: { items: [post('c', '2027-02-01T00:00:00Z')] } })
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.posts.map((p) => p.postId)).toEqual(['a', 'b'])
    expect(result.current.hasMore).toBe(true)
  })
})
