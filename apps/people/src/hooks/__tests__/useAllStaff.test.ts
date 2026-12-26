import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useAllStaff } from '../useAllStaff'

const m = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@edforge/api-client/hooks', () => ({ useStaffList: m.list }))

const read = (more: { hasMore: boolean; moreFailed?: boolean }) => {
  const loadMore = vi.fn()
  m.list.mockReturnValue({ rows: [], loadingMore: false, moreFailed: false, loadMore, ...more })
  renderHook(() => useAllStaff('s1'))
  return loadMore
}

describe('every staff member of a school', () => {
  it('asks for no more than the server takes, and reads on while there is a next page', () => {
    expect(read({ hasMore: true })).toHaveBeenCalled()
    expect(m.list).toHaveBeenLastCalledWith('s1', { limit: 100 }, undefined)
  })

  it('stops at the last page, and at a page that did not come', () => {
    expect(read({ hasMore: false })).not.toHaveBeenCalled()
    expect(read({ hasMore: true, moreFailed: true })).not.toHaveBeenCalled()
  })
})
