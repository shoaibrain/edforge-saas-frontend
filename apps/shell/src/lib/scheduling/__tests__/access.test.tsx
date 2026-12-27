import type { ReactNode } from 'react'
import { renderHook } from '@testing-library/react'
import { ABACContext, can, type ABACContextValue } from '@edforge/abac'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { schedulingAccessFrom, useSchedulingAccess, type SchedulingAccess } from '../access'

const SCHOOL = 'school-1'

function user(role: SchoolRole | 'TenantAdmin'): UserIdentity {
  return {
    id: 'user-1',
    tenantId: 'tenant-1',
    email: 'test@school.example',
    name: 'Test User',
    globalRole: role === 'TenantAdmin' ? 'TenantAdmin' : 'StandardUser',
    assignments: role === 'TenantAdmin' ? {} : { [SCHOOL]: role },
  } as UserIdentity
}

const flags = (on: (keyof SchedulingAccess)[]): SchedulingAccess => ({
  canViewCalendar: on.includes('canViewCalendar'),
  canEditCalendar: on.includes('canEditCalendar'),
  canViewScheduling: on.includes('canViewScheduling'),
  canCreateBell: on.includes('canCreateBell'),
  canEditBell: on.includes('canEditBell'),
  canDeleteBell: on.includes('canDeleteBell'),
  isLeader: on.includes('isLeader'),
})

const ALL = flags(['canViewCalendar', 'canEditCalendar', 'canViewScheduling', 'canCreateBell', 'canEditBell', 'canDeleteBell', 'isLeader'])
const VIEWER = flags(['canViewCalendar', 'canViewScheduling'])
const CALENDAR_ONLY = flags(['canViewCalendar'])

/** Identity DEFAULT_ROLE_PERMISSIONS (GET /roles/defaults), calendar and scheduling patterns only. */
const MATRIX: [SchoolRole | 'TenantAdmin', string[], SchedulingAccess][] = [
  ['TenantAdmin', [], ALL],
  ['Principal', ['calendar:view,edit', 'scheduling:*'], ALL],
  ['VicePrincipal', ['calendar:view,edit', 'scheduling:view,edit'], flags(['canViewCalendar', 'canEditCalendar', 'canViewScheduling', 'canEditBell', 'isLeader'])],
  ['Teacher', ['calendar:view', 'scheduling:view'], VIEWER],
  ['Staff', ['calendar:view', 'scheduling:view'], VIEWER],
  ['Counselor', ['calendar:view', 'scheduling:view'], VIEWER],
  ['Accountant', ['calendar:view'], CALENDAR_ONLY],
  ['Nurse', ['calendar:view'], CALENDAR_ONLY],
  ['Student', ['calendar:view'], CALENDAR_ONLY],
  ['Parent', ['calendar:view'], CALENDAR_ONLY],
]

describe('schedulingAccessFrom', () => {
  it.each(MATRIX)('%s, from the role defaults', (role, _granted, expected) => {
    const who = user(role)
    expect(schedulingAccessFrom((context) => can(who, context), SCHOOL)).toEqual(expected)
  })

  it.each(MATRIX)("%s, from the server's resolved set", (role, granted, expected) => {
    const who = user(role)
    const server = { permissionsBySchool: { [SCHOOL]: granted } }
    expect(schedulingAccessFrom((context) => can(who, context, server), SCHOOL)).toEqual(expected)
  })

  it('grants nothing without a school', () => {
    expect(schedulingAccessFrom(() => true, null)).toEqual(flags([]))
  })

  it('reads the asked school, not another one the person works at', () => {
    const who = { ...user('Teacher'), assignments: { [SCHOOL]: 'Teacher', 'school-2': 'Principal' } } as UserIdentity
    expect(schedulingAccessFrom((context) => can(who, context), SCHOOL)).toEqual(VIEWER)
    expect(schedulingAccessFrom((context) => can(who, context), 'school-2')).toEqual(ALL)
  })
})

describe('useSchedulingAccess', () => {
  it('reads the signed-in person and the server set from the ABAC context', () => {
    const value: ABACContextValue = {
      user: user('VicePrincipal'),
      activeSchoolId: SCHOOL,
      permissionsBySchool: { [SCHOOL]: ['calendar:view', 'scheduling:view'] },
    }
    const wrapper = ({ children }: { children: ReactNode }) => <ABACContext.Provider value={value}>{children}</ABACContext.Provider>
    const { result } = renderHook(() => useSchedulingAccess(SCHOOL), { wrapper })
    expect(result.current).toEqual(VIEWER)
  })
})
