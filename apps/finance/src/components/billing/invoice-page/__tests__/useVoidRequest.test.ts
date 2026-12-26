/**
 * Who cancels a bill and who asks the principal. The server's own answer to
 * the money-requests read says whether the school holds requests.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const h = vi.hoisted(() => ({ personas: ['accountant'] as string[], state: 'ready', drawn: false, asked: [] as unknown[] }))

vi.mock('@edforge/abac', () => ({ usePersonas: () => h.personas, useFinanceFlag: () => h.drawn }))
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

const run = (personas: string[], state = 'ready', drawn = false) => {
  Object.assign(h, { personas, state, drawn })
  return renderHook(() => useVoidRequest('school-1', 'inv-1')).result.current
}

beforeEach(() => {
  h.asked = []
})

describe('useVoidRequest', () => {
  it('the accountant asks when the server holds requests, though the drawn flow is off', () => {
    expect(run(['accountant']).asks).toBe(true)
  })

  it('the accountant cancels directly when the server has no requests', () => {
    expect(run(['accountant'], 'off')).toMatchObject({ asks: false, checking: false })
  })

  it('offers the accountant nothing until that is known', () => {
    expect(run(['accountant'], 'loading').checking).toBe(true)
  })

  it('the principal voids without asking, with or without the rule', () => {
    expect(run(['principal'])).toMatchObject({ principals: true, asks: false })
    expect(run(['principal'], 'off').principals).toBe(true)
  })

  it('the admin stays direct on a real school and asks in the drawn flow', () => {
    expect(run(['admin']).asks).toBe(false)
    expect(run(['admin'], 'ready', true).asks).toBe(true)
  })

  it('reads nothing for someone with no part in voiding', () => {
    expect(run(['vice-principal']).principals).toBe(false)
    expect(h.asked).toEqual([undefined])
  })
})
