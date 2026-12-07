/// <reference types="@testing-library/jest-dom" />
/**
 * Repairing a guardian's portal link: one call to repair-link (never the old
 * create-account-then-link chain), what each answer says, the student
 * reloaded afterwards, and the documented refusals in plain words, read from
 * real error envelopes at the apiPost boundary.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { toast } from 'sonner'
import type { ReactNode } from 'react'
import { useGuardianLinkRepair } from '../useGuardianLinkRepair'

const apiPost = vi.fn()
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const URL = '/academics/students/stu-1/guardians/grd-1/repair-link?schoolId=sch-1'
const guardian = { guardianId: 'grd-1', firstName: 'Bina', lastName: 'Thapa', relationship: 'mother', email: 'guardian.one@example.test', isPrimary: true, hasPortalAccess: false, canPickup: true } as never

const envelope = (status: number, data: Record<string, unknown>) =>
  new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, { status, data: { statusCode: status, timestamp: '2026-11-24T00:00:00Z', path: URL, ...data } } as AxiosResponse)

let client: QueryClient

function setup() {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  vi.spyOn(client, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => useGuardianLinkRepair('stu-1', 'sch-1'), { wrapper })
}

beforeEach(() => {
  apiPost.mockReset()
  for (const fn of [toast.success, toast.error, toast.info]) vi.mocked(fn).mockReset()
})

describe('useGuardianLinkRepair', () => {
  it('repairs with one call and says an existing account was linked, then reloads the student', async () => {
    apiPost.mockResolvedValue({ guardianId: 'grd-1', linkStatus: 'linked', reused: true })
    const { result } = setup()
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Bina Thapa is linked to their existing account.'))
    expect(apiPost).toHaveBeenCalledTimes(1)
    expect(apiPost).toHaveBeenCalledWith(URL)
    expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['students', 'profile', 'stu-1'] })
  })

  it('says an invitation went out, or that the account is still being made', async () => {
    apiPost.mockResolvedValueOnce({ guardianId: 'grd-1', linkStatus: 'invited', reused: false }).mockResolvedValueOnce({ guardianId: 'grd-1', linkStatus: 'missing' })
    const { result } = setup()
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Bina Thapa is invited. The invitation went to guardian.one@example.test.'))
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Bina Thapa's account is being set up. The invitation goes out shortly."))
  })

  it('still says something when the server answers a status it has no words for (S-13)', async () => {
    apiPost.mockResolvedValue({ guardianId: 'grd-1', linkStatus: 'pending' })
    const { result } = setup()
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Portal access for Bina Thapa is on its way.'))
  })

  it('says why a link failed', async () => {
    apiPost.mockResolvedValue({ guardianId: 'grd-1', linkStatus: 'failed', linkFailureCode: 'ACCOUNT_DISABLED' })
    const { result } = setup()
    act(() => result.current.repair(guardian))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Bina Thapa couldn't be linked.", { description: 'Their account is turned off. Turn it back on in Users & access, then try again.' }),
    )
  })

  it('refuses in plain words when the caller may not repair links', async () => {
    apiPost.mockRejectedValue(envelope(403, { code: 'REPAIR_LINK_FORBIDDEN', message: 'Only TenantAdmin, or the Principal or VicePrincipal of the school, can repair a portal link' }))
    const { result } = setup()
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Only a tenant admin, or the school's principal or vice principal, can link a guardian's portal account."))
  })

  it('reloads the student when the guardian or the account is gone', async () => {
    apiPost.mockRejectedValueOnce(envelope(404, { code: 'GUARDIAN_NOT_FOUND', message: 'No guardian with this id on the student' })).mockRejectedValueOnce(envelope(400, { code: 'UNKNOWN_USER', message: 'The user does not exist in this tenant' }))
    const { result } = setup()
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('This guardian was removed meanwhile. The record has been reloaded.', { id: 'version-conflict' }))
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('That account no longer exists. The record has been reloaded.', { id: 'version-conflict' }))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('marks the guardian being repaired', async () => {
    let resolve: (v: unknown) => void = () => undefined
    apiPost.mockReturnValue(new Promise((r) => { resolve = r }))
    const { result } = setup()
    act(() => result.current.repair(guardian))
    await waitFor(() => expect(result.current.repairingId).toBe('grd-1'))
    await act(async () => resolve({ guardianId: 'grd-1', linkStatus: 'linked' }))
    await waitFor(() => expect(result.current.repairingId).toBeNull())
  })
})
