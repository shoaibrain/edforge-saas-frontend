import { createElement, type ReactNode } from 'react'
import { renderHook } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import type { UserIdentity } from '@edforge/types'
import { ABACContext } from '../hooks'
import { useIsMoneyApprover, useKindRights, usePersonas } from './hooks'

const person = (assignments: UserIdentity['assignments'], globalRole = 'StandardUser') =>
  ({ id: 'u', email: 'e', name: 'n', tenantId: 't', globalRole, assignments }) as UserIdentity

const wrap = (user: UserIdentity) => ({ children }: { children: ReactNode }) =>
  createElement(ABACContext.Provider, { value: { user, activeSchoolId: 's-1' } }, children)

describe('rights hooks read the signed-in user at the active school', () => {
  it('usePersonas adds facts', () => {
    expect(renderHook(() => usePersonas({ warden: true }), { wrapper: wrap(person({ 's-1': 'Teacher' })) }).result.current).toEqual(['teacher', 'warden'])
  })
  it('useKindRights gives the principal the void decision and the accountant the ask', () => {
    const principal = renderHook(() => useKindRights('invoice', 'void-asked'), { wrapper: wrap(person({ 's-1': 'Principal' })) }).result.current
    expect(principal.job?.actions).toEqual(['approve', 'decline'])
    expect(principal.more).toEqual(['print-invoice', 'void-invoice'])
    const accountant = renderHook(() => useKindRights('invoice', 'owes'), { wrapper: wrap(person({ 's-1': 'Accountant' })) }).result.current
    expect(accountant).toEqual({ canCreate: true, job: { actions: ['take-payment', 'remind'] }, more: ['print-invoice', 'propose-credit-note', 'ask-to-void'] })
  })
  it('useIsMoneyApprover: a TenantAdmin approves, as the principal does', () => {
    expect(renderHook(() => useIsMoneyApprover(), { wrapper: wrap(person({}, 'TenantAdmin')) }).result.current).toBe(true)
    expect(renderHook(() => useIsMoneyApprover(), { wrapper: wrap(person({ 's-1': 'Principal' })) }).result.current).toBe(true)
  })
})
