import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const fetchNextPage = vi.fn()
let pages: { items: unknown[] }[] = [{ items: [] }]

vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useInfiniteQuery: () => ({ data: { pages }, hasNextPage: true, isFetchingNextPage: false, fetchNextPage, refetch: vi.fn() }),
}))

import { useAllSchoolCourses } from '../useCourses'

describe('a later page that arrives before it is ever seen loading', () => {
  it('asks for the page after it', () => {
    const { rerender } = renderHook(() => useAllSchoolCourses('school-1'))
    expect(fetchNextPage).toHaveBeenCalledTimes(1)
    pages = [...pages, { items: [] }]
    rerender()
    expect(fetchNextPage).toHaveBeenCalledTimes(2)
  })
})
