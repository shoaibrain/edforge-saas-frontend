import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useTeachingHere } from '../useTeachingHere'

const state = { staffId: 'staff-1' as string | null, pending: false }
vi.mock('@tanstack/react-query', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: state.staffId, isPending: state.pending, isError: false, refetch: vi.fn() }) }))

const rows = [
  { id: 'math', teacherId: 'staff-1' },
  { id: 'art', teacherId: 'staff-2', coTeacherIds: ['staff-1'] },
  { id: 'history', teacherId: 'staff-3' },
]

describe('whose lessons a class page calls theirs', () => {
  it('names the classrooms the person teaches or co-teaches', () => {
    state.staffId = 'staff-1'
    expect(renderHook(() => useTeachingHere(rows, true)).result.current.ids).toEqual(['math', 'art'])
  })

  it('names none for someone who teaches none of them, such as a counselor', () => {
    state.staffId = null
    expect(renderHook(() => useTeachingHere(rows, true)).result.current.ids).toEqual([])
  })
})
