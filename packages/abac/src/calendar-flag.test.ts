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
  it('turns calendarHomes on for a signed-in tenant now that it ships to all (#752 UI-25)', () => {
    expect(renderHook(() => useCalendarFlag('calendarHomes'), { wrapper }).result.current).toBe(true)
  })

  it('is on with no signed-in user too, since an all flag needs no tenant', () => {
    expect(renderHook(() => useCalendarFlag('calendarHomes')).result.current).toBe(true)
  })
})
