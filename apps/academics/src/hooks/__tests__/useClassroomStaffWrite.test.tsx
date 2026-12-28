/// <reference types="@testing-library/jest-dom" />
/**
 * The classroom-staff marks grant (acadSectionStaffWrite): while the switch is
 * off nobody is on staff and the signed-in person's staff link is not read;
 * on, it is read once from GET /users/:id and matched to the classroom's
 * teacher of record and co-teachers. Mocked at the API boundary.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'
import { getOwnStaffId } from '../../services/staff.service'
import { useClassroomStaffWrite } from '../useClassroomStaffWrite'
import { staffKindKeys } from '@edforge/api-client/hooks'

let staffWriteOn = false
vi.mock('@edforge/api-client/features', async () => ({
  ...(await vi.importActual<object>('@edforge/api-client/features')),
  useFeature: (key: string) => key === 'acadSectionStaffWrite' && staffWriteOn,
}))
vi.mock('../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiGet } from '../../lib/api'

const get = apiGet as unknown as ReturnType<typeof vi.fn>

const teacher = { id: 'user-7', email: '', name: 'Teacher', globalRole: 'TenantUser', tenantId: 'tenant-1', assignments: { 'school-1': 'Teacher' } } as unknown as UserIdentity

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: teacher, activeSchoolId: 'school-1' }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
}

const own = { teacherId: 'staff-7', coTeacherIds: [] }
const coTaught = { teacherId: 'staff-1', coTeacherIds: ['staff-7'] }
const other = { teacherId: 'staff-1', coTeacherIds: ['staff-2'] }

beforeEach(() => {
  vi.clearAllMocks()
  staffWriteOn = false
})

describe('getOwnStaffId', () => {
  it('reads GET /users/:id and returns its staff link', async () => {
    get.mockResolvedValue({ userId: 'user 7', staffId: 'staff-7' })
    await expect(getOwnStaffId('user 7')).resolves.toBe('staff-7')
    expect(get).toHaveBeenCalledWith('/users/user%207')
  })

  it('is null for a user with no staff record', async () => {
    get.mockResolvedValue({ userId: 'user-7' })
    await expect(getOwnStaffId('user-7')).resolves.toBeNull()
  })
})

describe('useClassroomStaffWrite', () => {
  it('grants nothing and reads nothing while the switch is off', () => {
    const { result } = renderHook(() => useClassroomStaffWrite(), { wrapper })
    expect(result.current(own)).toBe(false)
    expect(get).not.toHaveBeenCalled()
  })

  it('grants the classrooms the signed-in person teaches or co-teaches once the switch is on, whatever the school', async () => {
    staffWriteOn = true
    get.mockResolvedValue({ userId: 'user-7', staffId: 'staff-7' })
    const { result } = renderHook(() => useClassroomStaffWrite(), { wrapper })
    await waitFor(() => expect(result.current(own)).toBe(true))
    expect(get).toHaveBeenCalledWith('/users/user-7')
    expect(result.current(coTaught)).toBe(true)
    expect(result.current(other)).toBe(false)
  })

  it('still finds the staff link when the account read is already held for this person', async () => {
    staffWriteOn = true
    get.mockResolvedValue({ userId: 'user-7', staffId: 'staff-7' })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(staffKindKeys.own('user-7'), { userId: 'user-7', staffId: 'staff-7' })
    const held = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <ABACContext.Provider value={{ user: teacher, activeSchoolId: 'school-1' }}>{children}</ABACContext.Provider>
      </QueryClientProvider>
    )
    const { result } = renderHook(() => useClassroomStaffWrite(), { wrapper: held })
    await waitFor(() => expect(result.current(own)).toBe(true))
  })

  it('grants nothing to someone with no staff record', async () => {
    staffWriteOn = true
    get.mockResolvedValue({ userId: 'user-7' })
    const { result } = renderHook(() => useClassroomStaffWrite(), { wrapper })
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    expect(result.current(own)).toBe(false)
  })
})
