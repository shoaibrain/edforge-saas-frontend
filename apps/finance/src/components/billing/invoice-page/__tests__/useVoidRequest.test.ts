/**
 * Who cancels a bill and who asks the principal. The server's own answer to
 * the money-requests read says whether the school holds requests.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const h = vi.hoisted(() => ({ personas: ['accountant'] as string[], state: 'ready', asked: [] as unknown[] }))

vi.mock('@edforge/abac', () => ({ usePersonas: () => h.personas }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: undefined }) }))
vi.mock('@edforge/finance-services', () => {
  const write = () => ({ mutateAsync: vi.fn(), isPending: false })
  return {
    useMoneyRequests: (schoolId: unknown) => {
      h.asked.push(schoolId)
      return { state: h.state, rows: [] }
    },
    useMoneyApprovals: () => ({ data: undefined }),
    useUserDisplayNames: () => ({}),
    useAskForMoneyChange: write,
    useApproveMoneyRequest: write,
    useDeclineMoneyRequest: write,
    useWithdrawMoneyRequest: write,
  }
})

import { useVoidRequest } from '../useVoidRequest'

const run = (personas: string[], state = 'ready') => {
  Object.assign(h, { personas, state })
  return renderHook(() => useVoidRequest('school-1', 'inv-1')).result.current
}

beforeEach(() => {
  h.asked = []
})

describe('useVoidRequest', () => {
  it('the accountant asks when the server holds requests', () => {
    expect(run(['accountant']).asks).toBe(true)
  })

  it('the accountant cancels directly when the server has no requests', () => {
    expect(run(['accountant'], 'off')).toMatchObject({ asks: false, checking: false })
  })

  it('offers the accountant nothing until that is known', () => {
    for (const state of ['loading', 'refused']) expect(run(['accountant'], state).checking).toBe(true)
  })

  it('a failed read holds the cancel and says so, for anyone who may void', () => {
    for (const persona of ['accountant', 'principal', 'admin']) expect(run([persona], 'failed')).toMatchObject({ unchecked: true, checking: false })
    expect(run(['accountant']).unchecked).toBe(false)
  })

  it('the principal and the admin void without asking, with or without the rule', () => {
    for (const persona of ['principal', 'admin']) {
      expect(run([persona])).toMatchObject({ principals: true, asks: false, checking: false })
      expect(run([persona], 'off').principals).toBe(true)
    }
  })

  it('reads nothing for someone with no part in voiding', () => {
    expect(run(['vice-principal']).principals).toBe(false)
    expect(h.asked).toEqual([undefined])
  })
})
