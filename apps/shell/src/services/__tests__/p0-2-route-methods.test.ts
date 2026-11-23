/**
 * Catch-up P0-2: each call uses the method and body the API defines
 * (tenant-api-lambda.json): academic year PUT, tenant and department PATCH,
 * global role `{ globalRole }` with the server's role names.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet, apiPatch, apiPost, apiPut } from '../../lib/api'
import { updateAcademicYear, updateTenant, updateDepartment } from '../tenant.service'
import { changeGlobalRole, createUser, listUsers, toServerRole } from '../users.service'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

describe('P0-2 route methods', () => {
  beforeEach(() => vi.clearAllMocks())

  it('edits an academic year with PUT', async () => {
    mock(apiPut).mockResolvedValue({ yearId: 'y', schoolId: 's', name: 'n', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active' })
    await updateAcademicYear('s', 'y', { name: 'n' } as never)
    expect(apiPut).toHaveBeenCalledWith('/schools/s/academic-years/y', { name: 'n' })
    expect(apiPatch).not.toHaveBeenCalled()
  })

  it('updates the tenant and a department with PATCH', async () => {
    mock(apiPatch).mockResolvedValue({ departmentId: 'd', name: 'n' })
    await updateTenant('t', { name: 'x' } as never)
    await updateDepartment('s', 'd', { name: 'n' } as never)
    expect(mock(apiPatch).mock.calls.map((c) => c[0])).toEqual(['/tenants/t', '/schools/s/departments/d'])
    expect(apiPut).not.toHaveBeenCalled()
  })

  it('changes the global role with { globalRole } and the server role name', async () => {
    mock(apiPatch).mockResolvedValue({ userId: 'u', previousRole: 'TenantAdmin', newRole: 'TenantUser', sessionsRevoked: 1 })
    await changeGlobalRole('u', 'StandardUser')
    expect(apiPatch).toHaveBeenCalledWith('/users/u/global-role', { globalRole: 'TenantUser' })
    await changeGlobalRole('u', 'TenantAdmin')
    expect(apiPatch).toHaveBeenLastCalledWith('/users/u/global-role', { globalRole: 'TenantAdmin' })
  })

  it('reads TenantUser rows as StandardUser and filters and creates with TenantUser', async () => {
    mock(apiGet).mockResolvedValue({ items: [{ userId: 'a', globalRole: 'TenantUser' }, { userId: 'b', globalRole: 'TenantAdmin' }], hasMore: false })
    const page = await listUsers({ globalRole: 'StandardUser' })
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 50, globalRole: 'TenantUser' })
    expect(page.items.map((u) => u.globalRole)).toEqual(['StandardUser', 'TenantAdmin'])

    mock(apiPost).mockResolvedValue({ userId: 'c', globalRole: 'TenantUser' })
    const created = await createUser({ email: 'e', firstName: 'f', lastName: 'l', globalRole: 'StandardUser' })
    expect(mock(apiPost).mock.calls[0][1]).toMatchObject({ globalRole: 'TenantUser' })
    expect(created.globalRole).toBe('StandardUser')
    expect(toServerRole('anything')).toBe('TenantUser')
  })
})
