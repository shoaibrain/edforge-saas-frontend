/**
 * Who may upload their own photo (A-1, edforge#2200 Q16): staff, guardians and
 * organization admins always; a student only aged 13 to 18 and only where the
 * school turned `features.studentSelfPhotoUpload` on. Anything unknown is no.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { UserIdentity } from '@edforge/types'
import { PERSONAS, SCHOOLS } from '@/test/personas'

const state = vi.hoisted(() => ({
  user: null as UserIdentity | null,
  activeSchoolId: null as string | null,
  dateOfBirth: undefined as string | undefined,
  hasRecord: true,
  documentsOn: true,
  listed: false,
}))
const getSchoolConfiguration = vi.hoisted(() => vi.fn())
const readSwitches = vi.hoisted(() => vi.fn())

vi.mock('@edforge/abac', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAcadFlag: (flag: string) => flag === 'acadStudentDocuments' && state.documentsOn,
  isListedSchool: () => state.listed,
}))
vi.mock('@edforge/api-client/features', () => ({ featureSwitchesQuery: () => ({ queryKey: ['features'], queryFn: readSwitches }) }))

vi.mock('../../stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: state.user }) }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: state.activeSchoolId }) }))
vi.mock('../useStudentIdentity', () => ({
  useStudentIdentity: () => ({ studentProfile: state.hasRecord ? { studentId: 's1', dateOfBirth: state.dateOfBirth } : null }),
}))
vi.mock('../../services/tenant.service', () => ({ tenantService: { getSchoolConfiguration } }))
vi.mock('@edforge/date-utils', async (importOriginal) => ({ ...(await importOriginal<object>()), useSchoolToday: () => '2026-12-18' }))

import { useOwnPhotoUploadAllowed, useStudentPhotoGate } from '../useOwnPhotoUpload'

function withClient<T>(hook: () => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(hook, { wrapper })
}
const run = () => withClient(() => useOwnPhotoUploadAllowed())

const settle = () => act(() => new Promise((r) => setTimeout(r, 20)))

beforeEach(() => {
  getSchoolConfiguration.mockReset()
  state.activeSchoolId = SCHOOLS.scoggins.id
  state.dateOfBirth = '2011-03-02'
  state.hasRecord = true
  state.documentsOn = true
  state.listed = false
  readSwitches.mockReset()
})

describe('useStudentPhotoGate', () => {
  it("offers a student their picture only once the school's student documents are on, as the server does", async () => {
    state.user = PERSONAS.student
    getSchoolConfiguration.mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, features: { studentSelfPhotoUpload: true } })
    const on = withClient(() => useStudentPhotoGate())
    await waitFor(() => expect(on.result.current).toBe('allowed'))
    state.documentsOn = false
    const off = withClient(() => useStudentPhotoGate())
    await settle()
    expect(off.result.current).toBe('no')
  })

  it('offers nothing when the server’s switches can’t be read', async () => {
    state.user = PERSONAS.student
    state.listed = true
    readSwitches.mockRejectedValue(new Error('down'))
    getSchoolConfiguration.mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, features: { studentSelfPhotoUpload: true } })
    const { result } = withClient(() => useStudentPhotoGate())
    await waitFor(() => expect(result.current).toBe('no'))
    expect(readSwitches).toHaveBeenCalled()
  })
})

describe('useOwnPhotoUploadAllowed', () => {
  it('lets staff, guardians and organization admins upload without asking the school', async () => {
    for (const persona of [PERSONAS.orgAdmin, PERSONAS.genericOrgAdmin, PERSONAS.teacher, PERSONAS.principal, PERSONAS.parent, PERSONAS.teacherAndParent]) {
      state.user = persona
      expect(run().result.current).toBe(true)
    }
    expect(getSchoolConfiguration).not.toHaveBeenCalled()
  })

  it('keeps a student out while the school has not turned self-photos on (the default)', async () => {
    state.user = PERSONAS.student
    for (const features of [undefined, {}, { studentSelfPhotoUpload: false }]) {
      getSchoolConfiguration.mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, features })
      const { result } = run()
      await settle()
      expect(result.current).toBe(false)
    }
    expect(getSchoolConfiguration).toHaveBeenCalledWith(SCHOOLS.scoggins.id)
  })

  it('lets a student aged 13 to 18 upload once the school allows it', async () => {
    state.user = PERSONAS.student
    getSchoolConfiguration.mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, features: { studentSelfPhotoUpload: true } })
    for (const dateOfBirth of ['2013-12-18', '2011-03-02', '2007-12-19']) {
      state.dateOfBirth = dateOfBirth
      const { result } = run()
      await waitFor(() => expect(result.current).toBe(true))
    }
  })

  it('never lets a student under 13, or past 18, upload, even where the school allows it', async () => {
    state.user = PERSONAS.student
    getSchoolConfiguration.mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, features: { studentSelfPhotoUpload: true } })
    for (const dateOfBirth of ['2013-12-19', '2018-06-01', '2007-12-18']) {
      state.dateOfBirth = dateOfBirth
      const { result } = run()
      await settle()
      expect(result.current).toBe(false)
    }
  })

  it('says no while loading, without a birth date or record, and when the school cannot be read', async () => {
    state.user = PERSONAS.student
    getSchoolConfiguration.mockReturnValue(new Promise(() => undefined))
    expect(run().result.current).toBe(false)

    getSchoolConfiguration.mockResolvedValue({ schoolId: SCHOOLS.scoggins.id, features: { studentSelfPhotoUpload: true } })
    state.dateOfBirth = undefined
    const noDate = run()
    await settle()
    expect(noDate.result.current).toBe(false)

    state.dateOfBirth = '2011-03-02'
    state.hasRecord = false
    const noRecord = run()
    await settle()
    expect(noRecord.result.current).toBe(false)

    state.hasRecord = true
    getSchoolConfiguration.mockRejectedValue(Object.assign(new Error('403'), { status: 403 }))
    const refused = run()
    await settle()
    expect(refused.result.current).toBe(false)

    state.activeSchoolId = null
    const noSchool = run()
    await settle()
    expect(noSchool.result.current).toBe(false)
  })

  it('says no with nobody signed in', () => {
    state.user = null
    expect(run().result.current).toBe(false)
  })
})
