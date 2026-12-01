import { createElement, type ReactNode } from 'react'
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { UserIdentity } from '@edforge/types'
import { ABACContext } from './hooks'
import { useCalendarFlag } from './calendar-flag'

const user = { id: 'u', email: 'e', name: 'n', tenantId: 't-1', globalRole: 'TenantAdmin', assignments: {} } as UserIdentity
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(ABACContext.Provider, { value: { user, activeSchoolId: null } }, children)

describe('useCalendarFlag', () => {
  it('keeps calendarHomes off for a signed-in tenant while the flag ships off', () => {
    expect(renderHook(() => useCalendarFlag('calendarHomes'), { wrapper }).result.current).toBe(false)
  })

  it('is off with no signed-in user', () => {
    expect(renderHook(() => useCalendarFlag('calendarHomes')).result.current).toBe(false)
  })
})
