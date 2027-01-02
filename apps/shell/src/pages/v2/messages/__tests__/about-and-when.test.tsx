import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement, type ReactNode } from 'react'
import type { Conversation } from '@edforge/api-client/hooks'

const get = vi.hoisted(() => vi.fn())
const kids = vi.hoisted(() => ({ rows: [] as object[] }))
vi.mock('@edforge/api-client', () => ({ apiGet: get }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, v: Record<string, unknown>) => `${key}:${Object.values(v).join(' ')}` }) }))
vi.mock('../../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ children: kids.rows }) }))

import { useAbout } from '../useAbout'
import { listTime } from '../when'

const talk = { studentId: 'st1' } as Conversation

const about = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(() => useAbout('sc', 'admin', [talk]), {
    wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children),
  })
}

describe('the line that says whom a conversation is about', () => {
  it('adds the class letter, reading further pages until the student is found', async () => {
    get.mockImplementation((path: string, params: { cursor?: string }) => {
      if (path.endsWith('/st1')) return Promise.resolve({ firstName: 'Anna', currentGradeLevel: '5' })
      return Promise.resolve(params.cursor ? { items: [{ studentId: 'st1', classSection: 'A' }], hasMore: false } : { items: [], hasMore: true, lastEvaluatedKey: 'next' })
    })
    const { result } = about()
    await waitFor(() => expect(result.current.line(talk)).toBe('aboutClass:Anna 5 A'))
  })

  it('keeps the grade when the class letter cannot be read', async () => {
    get.mockImplementation((path: string) =>
      path.endsWith('/st1') ? Promise.resolve({ firstName: 'Anna', currentGradeLevel: '5' }) : Promise.reject(new Error('switched off')),
    )
    const { result } = about()
    await waitFor(() => expect(result.current.line(talk)).toBe('aboutGrade:Anna 5'))
  })
})

describe('the line over a thread on its own page', () => {
  it('names the child in full with their class and student number', async () => {
    get.mockImplementation((path: string) =>
      Promise.resolve(path.endsWith('/st1') ? { firstName: 'Anna', lastName: 'Carter', studentNumber: '2024-0449', currentGradeLevel: '5' } : { items: [{ studentId: 'st1', classSection: 'A' }], hasMore: false }),
    )
    const { result } = about()
    await waitFor(() => expect(result.current.full(talk)).toEqual({ line: 'aboutClass:Anna Carter 5 A · studentNumber:2024-0449', face: { id: 'st1', name: 'Anna Carter' } }))
  })
})

describe('a parent’s line', () => {
  it('says the section did not load, instead of leaving it out as if there were none', async () => {
    kids.rows = [{ studentId: 'st1', firstName: 'Anna', gradeLevel: '5' }]
    get.mockImplementation(() => Promise.reject(new Error('down')))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useAbout('sc', 'parent', [talk]), {
      wrapper: ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children),
    })
    await waitFor(() => expect(result.current.line(talk)).toBe('aboutGradeUnread:Anna 5'))
  })
})

describe('a list row’s time', () => {
  const when = { timeZone: 'America/Denver', language: 'en', today: '2027-02-10', yesterdayWord: 'Yesterday' }
  it('names the weekday within the week and the date before it', () => {
    expect(listTime('2027-02-09T20:00:00Z', when)).toBe('Yesterday')
    expect(listTime('2027-02-08T20:00:00Z', when)).toBe('Monday')
    expect(listTime('2027-02-04T20:00:00Z', when)).toBe('Thursday')
    expect(listTime('2027-02-03T20:00:00Z', when)).toBe('Feb 3')
  })
})
