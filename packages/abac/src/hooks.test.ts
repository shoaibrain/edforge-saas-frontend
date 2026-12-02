import { createElement, type ReactNode } from 'react'
import { renderHook } from '@testing-library/react'
import type { UserIdentity } from '@edforge/types'
import { ABACContext, usePermission, usePermissionCheck, useResourcePermissions, type ABACContextValue } from './hooks'

const teacher = { id: 'u', email: 'e', name: 'n', tenantId: 't', globalRole: 'StandardUser', assignments: { 's-1': 'Teacher' } } as UserIdentity

function withContext(value: Partial<ABACContextValue>) {
  return ({ children }: { children: ReactNode }) =>
    createElement(ABACContext.Provider, { value: { user: teacher, activeSchoolId: 's-1', ...value } }, children)
}

const withOverride = withContext({ permissionsBySchool: { 's-1': ['grades:view,edit,create', 'courses:view'] } })

describe('hooks read the server set from the context', () => {
  it('usePermission', () => {
    expect(renderHook(() => usePermission('create', 'students'), { wrapper: withContext({}) }).result.current).toBe(false)
    const withStudentCreate = withContext({ permissionsBySchool: { 's-1': ['students:view,create'] } })
    expect(renderHook(() => usePermission('create', 'students'), { wrapper: withStudentCreate }).result.current).toBe(true)
  })

  it('useResourcePermissions', () => {
    const { result } = renderHook(() => useResourcePermissions('grades'), { wrapper: withOverride })
    expect(result.current).toMatchObject({ view: true, create: true, edit: true, delete: false })
  })

  it('usePermissionCheck answers for any pair and school', () => {
    const { result } = renderHook(() => usePermissionCheck(), { wrapper: withOverride })
    expect(result.current({ action: 'create', resource: 'grades', schoolId: 's-1' })).toBe(true)
    expect(result.current({ action: 'view', resource: 'students', schoolId: 's-1' })).toBe(false)
    expect(result.current({ action: 'view', resource: 'settings', schoolId: 's-1' })).toBe(true)
  })
})
