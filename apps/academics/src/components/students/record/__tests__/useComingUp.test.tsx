import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useHomeworkDue } from '../useComingUp'

const item = (itemId: string, over: object) => ({ itemId, sectionId: 'sec-1', title: itemId, type: 'assignment', status: 'published', dueDate: '2027-02-11', ...over })
vi.mock('../../../../hooks/useSections', () => ({ useStudentSections: () => ({ data: [{ sectionId: 'sec-1', courseName: 'Science' }, { sectionId: 'sec-2' }] }) }))
vi.mock('../../../../services/academics.service', () => ({
  getClassworkItems: (sectionId: string) =>
    sectionId === 'sec-2'
      ? Promise.reject(new Error('refused'))
      : Promise.resolve({ sectionId, topics: [], items: [item('later', { dueDate: '2027-02-20' }), item('past', { dueDate: '2027-02-09' }), item('draft', { status: 'draft' }), item('reading', { type: 'material' }), item('next', {})] }),
}))

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>

describe('useHomeworkDue', () => {
  it('gives the next published work that is due, and tells that a classroom failed', async () => {
    const { result } = renderHook(() => useHomeworkDue('s-1', 'school-1', 'year-1', '2027-02-10', true), { wrapper })
    await waitFor(() => expect(result.current).toEqual({ failed: true, items: [{ itemId: 'next', sectionId: 'sec-1', title: 'next', about: 'Science', dueDate: '2027-02-11' }] }))
  })
})
