/// <reference types="@testing-library/jest-dom" />
/**
 * Clearing a saved attendance mark, mocked at the API boundary: unmarking a
 * saved row asks first, then clears it on the server; a refusal is worded.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../../lib/i18n'
import { TakeAttendanceStep } from '../TakeAttendanceStep'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const persistLocally = vi.fn()
const save = vi.fn(() => Promise.resolve())

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({
    isLoading: false,
    data: { students: [{ studentId: 's1', studentName: 'Aafrin Khatun', studentNumber: 'S-019' }, { studentId: 's2', studentName: 'Bikash Gurung', studentNumber: 'S-226' }] },
  }),
}))
vi.mock('../../../../../hooks/useAttendance', async () => ({
  ...(await vi.importActual<object>('../../../../../hooks/useAttendance')),
  useCalendarDate: () => ({ data: { isInstructionalDay: true } }),
  useAttendancePolicy: () => ({ data: { effectiveMode: 'per_section_granular' } }),
  usePresenceLocks: () => ({ data: { locks: [] } }),
}))
vi.mock('../../../../../hooks/useOfflineAttendance', () => ({
  useOfflineAttendance: () => ({ saveStatus: 'idle', isOnline: true, persistLocally, save, keepDraft: vi.fn(), dropDraft: vi.fn(), clearSaved: vi.fn(), draft: null }),
}))

import { apiDelete, apiGet } from '../../../../../lib/api'

const get = apiGet as unknown as ReturnType<typeof vi.fn>
const del = apiDelete as unknown as ReturnType<typeof vi.fn>

const section = { sectionId: 'sec-1', schoolId: SCHOOL } as SectionResponseDto

function Harness() {
  const { t } = useAcademicsI18n()
  return <TakeAttendanceStep section={section} schoolId={SCHOOL} day="2026-11-18" today="2026-11-18" calendar="gregorian" canTake onBack={vi.fn()} onDay={vi.fn()} t={t} />
}

const renderStep = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><Harness /></QueryClientProvider>)
// A saved day reads as pills until Change (P-5 board 4, S11-03).
const savedPresent = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name: "Change this day's attendance" }))
  return within(await screen.findByRole('radiogroup', { name: `Attendance for ${name}` })).findByRole('radio', { name: 'Present', checked: true })
}

describe('TakeAttendanceStep, clearing a saved mark', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    get.mockImplementation(async (url: string) =>
      url === '/academics/section-attendance'
        ? {
            items: [
              { studentId: 's1', status: 'present', schoolId: SCHOOL, sectionId: 'sec-1', date: '2026-11-18' },
              { studentId: 's2', status: 'present', schoolId: SCHOOL, sectionId: 'sec-1', date: '2026-11-18' },
            ],
            hasMore: false,
          }
        : {},
    )
  })

  it('asks first, then clears the unmarked row on the server', async () => {
    const user = userEvent.setup()
    del.mockResolvedValue(undefined)
    renderStep()
    await user.click(await savedPresent('Aafrin Khatun'))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Clear 1 saved mark?' })
    expect(dialog).toHaveTextContent('Aafrin Khatun will show as not marked on')
    expect(del).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Clear and save' }))
    await waitFor(() => expect(del).toHaveBeenCalledWith(`/academics/section-attendance/2026-11-18/sec-1/s1?schoolId=${SCHOOL}`))
    expect(toast.success).toHaveBeenCalledWith('Cleared 1 mark')
    expect(persistLocally).not.toHaveBeenCalled()
  })

  it('keeps the mark when the confirm is declined', async () => {
    const user = userEvent.setup()
    renderStep()
    await user.click(await savedPresent('Aafrin Khatun'))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    await user.click(await screen.findByRole('button', { name: 'Keep them' }))
    expect(del).not.toHaveBeenCalled()
  })

  it('words a closed classroom refusal by name', async () => {
    const user = userEvent.setup()
    del.mockRejectedValue(Object.assign(new Error('closed'), {
      response: { status: 409, data: { statusCode: 409, errorCode: 'CONFLICT', code: 'SECTION_CLOSED', message: 'This classroom is closed; reopen it to make changes.', meta: { sectionId: 'sec-1' }, timestamp: 't', requestId: 'r', path: '/academics/section-attendance' } },
    }))
    renderStep()
    await user.click(await savedPresent('Aafrin Khatun'))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    await user.click(await screen.findByRole('button', { name: 'Clear and save' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't clear 1: Aafrin Khatun", { description: 'This classroom is closed. Reopen it to make changes.' }))
  })

  it('words a clear refused because the classroom does not meet that day (edforge#1767)', async () => {
    const user = userEvent.setup()
    del.mockRejectedValue(Object.assign(new Error('no'), {
      response: { status: 400, data: { statusCode: 400, errorCode: 'BAD_REQUEST', code: 'ATTENDANCE_SECTION_NOT_MEETING', message: 'x', timestamp: 't', requestId: 'r', path: '/academics/section-attendance' } },
    }))
    renderStep()
    await user.click(await savedPresent('Aafrin Khatun'))
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    await user.click(await screen.findByRole('button', { name: 'Clear and save' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't clear 1: Aafrin Khatun", { description: 'This classroom does not meet on that day, so attendance cannot be taken for it.' }))
  })
})
