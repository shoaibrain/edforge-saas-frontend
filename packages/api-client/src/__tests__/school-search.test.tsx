/** The search across a school, against the draft of edforge #2401. */
import { createElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../index', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../index'
import { useSchoolSearch, type SearchGroupKey } from '../hooks'

const get = vi.mocked(apiGet)
const ALL: SearchGroupKey[] = ['students', 'staff', 'contacts', 'sections', 'invoices', 'receipts']
const row = { id: 'st1', kind: 'student', schoolId: 's1', title: 'Maya Okafor', open: { studentId: 'st1' } }
const group = (...items: object[]) => ({ items, hasMore: false })
const refusal = (status: number) => Object.assign(new Error('X'), { response: { status, data: { code: 'X', message: 'X' } } })

function search(text: string, groups = ALL) {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return renderHook(() => useSchoolSearch('s1', text, { groups }), { wrapper }).result
}
/** Answers by service: academics, identity (staff), finance. */
function answer(academics: unknown, identity: unknown, finance: unknown) {
  get.mockImplementation(async (url) => {
    const given = url.startsWith('/academics') ? academics : url.startsWith('/finance') ? finance : identity
    if (given instanceof Error) throw given
    return given
  })
}

beforeEach(() => {
  get.mockReset()
})

it('asks the three services at once and keeps each group apart', async () => {
  answer({ groups: { students: group(row), contacts: group(), sections: group() } }, { groups: { staff: group() } }, { groups: { invoices: group(), receipts: group() } })
  const result = search('  maya ')
  expect(result.current.groups.students).toEqual({ state: 'loading' })
  await waitFor(() => expect(result.current.groups.students).toEqual({ state: 'ready', rows: [row], hasMore: false }))
  expect(Object.keys(result.current.groups).sort()).toEqual([...ALL].sort())
  expect(get.mock.calls.map(([url, params]) => [url, params])).toEqual([
    ['/academics/schools/s1/search', { q: 'maya' }],
    ['/schools/s1/search', { q: 'maya' }],
    ['/finance/schools/s1/search', { q: 'maya' }],
  ])
})

it('a service that fails costs only its own groups, and a refused one has none', async () => {
  answer({ groups: { students: group(row), contacts: { ...group(), unavailable: true } } }, refusal(500), refusal(403))
  const result = search('maya')
  await waitFor(() => expect(result.current.groups).toEqual({
    students: { state: 'ready', rows: [row], hasMore: false },
    contacts: { state: 'unavailable' },
    staff: { state: 'unavailable' },
  }))
})

it('an answer with no groups is unavailable, never a crash', async () => {
  answer({}, {}, { groups: { invoices: group(), receipts: group() } })
  const result = search('maya', ['students', 'staff', 'invoices'])
  await waitFor(() => expect(result.current.groups).toEqual({ students: { state: 'unavailable' }, staff: { state: 'unavailable' }, invoices: { state: 'ready', rows: [], hasMore: false } }))
})

it('a search that is switched off, or not on the server yet, says off and not that nothing was found', async () => {
  answer(refusal(404), refusal(404), refusal(404))
  const result = search('maya')
  await waitFor(() => expect(new Set(Object.values(result.current.groups).map((g) => g.state))).toEqual(new Set(['off'])))
  expect(Object.keys(result.current.groups)).toHaveLength(ALL.length)
})

it('asks only the services whose groups this person sees', async () => {
  answer({ groups: { students: group(row), contacts: group() } }, {}, {})
  const result = search('maya', ['students'])
  await waitFor(() => expect(result.current.groups).toEqual({ students: { state: 'ready', rows: [row], hasMore: false } }))
  expect(get).toHaveBeenCalledTimes(1)
})

it.each(['', ' m ', 'x'.repeat(101)])('asks nothing for %j', (text) => {
  expect(search(text).current).toMatchObject({ asked: false, groups: {} })
  expect(get).not.toHaveBeenCalled()
})
