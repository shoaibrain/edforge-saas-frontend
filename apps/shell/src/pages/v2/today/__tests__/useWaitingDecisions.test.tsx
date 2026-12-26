import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const read = vi.hoisted(() => ({ data: undefined as { items: unknown[]; unavailable?: string[] } | undefined, stale: false }))
vi.mock('@edforge/api-client/hooks', () => ({ useApprovalsInbox: () => read, useStudentRecord: () => ({ data: undefined }) }))

import { useWaitingDecisions } from '../useWaitingDecisions'

const money = (n: number) => `$${n}`
const ask = (refunds: boolean) => renderHook(() => useWaitingDecisions('s', { canRead: true, refunds, money, today: '2027-02-10' })).result.current.answered

describe('whether no card means nothing waits', () => {
  beforeEach(() => {
    read.data = { items: [], unavailable: [] }
    read.stale = false
  })
  it('does once the inbox has answered in full', () => {
    expect(ask(true)).toBe(true)
  })
  it('does not while loading or after a failed read', () => {
    read.data = undefined
    expect(ask(true)).toBe(false)
    read.data = { items: [] }
    read.stale = true
    expect(ask(true)).toBe(false)
  })
  it('does not when results, or a principal’s refunds, could not be read', () => {
    read.data = { items: [], unavailable: ['results_publish'] }
    expect(ask(false)).toBe(false)
    read.data = { items: [], unavailable: ['finance'] }
    expect(ask(true)).toBe(false)
    expect(ask(false)).toBe(true)
  })
})
