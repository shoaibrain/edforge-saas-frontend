/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../../../lib/i18n'
import { TakeAttendanceStep } from '../../TakeAttendanceStep'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const bulk = vi.fn((_input: { date: string; sectionId: string }) => Promise.resolve())
let records: Array<{ studentId: string; status: string; excuseReason?: string; notes?: string }> = []
let locks: Array<{ studentId: string; lockedBySectionId: string; lockedBySectionName?: string; status: string }> = []
let locksLoading = false

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }) }))
const FOUR = [
  { studentId: 's3', studentName: 'Chandan Gurung', studentNumber: 'S-207', rollNumber: '3' },
  { studentId: 's1', studentName: 'Aafrin Khatun', studentNumber: 'S-019', rollNumber: '1' },
  { studentId: 's2', studentName: 'Bikash Gurung', studentNumber: 'S-226', rollNumber: '2' },
  { studentId: 's4', studentName: 'Dipa Rai', studentNumber: 'S-301', rollNumber: '4' },
]
let roster = FOUR
vi.mock('../../../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({ isLoading: false, data: { students: roster } }),
}))
vi.mock('../../../../../../hooks/useSectionAttendance', () => ({
  useSectionAttendanceRecords: () => ({ isLoading: false, data: records }),
  useRecordBulkSectionAttendance: () => ({ mutateAsync: bulk }),
  useClearSectionAttendance: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../../../../hooks/useAttendance', () => ({
  useCalendarDate: () => ({ data: { isInstructionalDay: true } }),
  useAttendancePolicy: () => ({ data: { effectiveMode: 'daily_presence' } }),
  usePresenceLocks: () => (locksLoading ? { isLoading: true, data: undefined } : { data: { locks } }),
}))

function setPhone(phone: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: phone ? query.includes('max-width: 767px') : query.includes('min-width: 1024px'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const section = { sectionId: 'sec-1', schoolId: SCHOOL, sectionName: 'Class 5 A' } as SectionResponseDto

function Harness({ day = '2026-11-18' }: { day?: string }) {
  const { t } = useAcademicsI18n()
  return <TakeAttendanceStep section={section} schoolId={SCHOOL} day={day} today="2026-11-18" calendar="gregorian" canTake onBack={vi.fn()} onDay={vi.fn()} t={t} />
}

const row = (name: string) => screen.getByRole('radiogroup', { name: `Attendance for ${name}` })

const QUEUE = 'attendance:11111111-1111-1111-1111-111111111111:sec-1:2026-11-18'

describe('Roll call writes only on Save (Q6, S11-05)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setPhone(false)
    roster = FOUR
    records = []
    locks = []
    locksLoading = false
  })
  afterEach(async () => {
    const i18n = initI18n()
    if (i18n.language !== 'en') await i18n.changeLanguage('en')
  })

  it('a tapped mark is kept on this device and back after a reload, never sent', async () => {
    const user = userEvent.setup()
    const first = render(<Harness />)
    await user.click(within(row('Bikash Gurung')).getByRole('radio', { name: 'Absent' }))
    expect(localStorage.getItem(`${QUEUE}:draft`)).toContain('s2')
    first.unmount()

    render(<Harness />)
    expect(within(row('Bikash Gurung')).getByRole('radio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
    expect(within(row('Aafrin Khatun')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(bulk).not.toHaveBeenCalled()
  })

  it('a queued save the server already holds is dropped, not sent again', async () => {
    records = [
      { studentId: 's1', status: 'present' },
      { studentId: 's2', status: 'absent', excuseReason: 'medical' },
    ]
    localStorage.setItem(QUEUE, JSON.stringify({
      entries: [{ studentId: 's1', status: 'present', notes: '' }, { studentId: 's2', status: 'absent', notes: '', excuseReason: 'medical' }],
      lastSavedAt: null,
      dirty: true,
      owner: null,
    }))
    render(<Harness />)
    await waitFor(() => expect(localStorage.getItem(QUEUE)).toBeNull())
    expect(bulk).not.toHaveBeenCalled()
  })

  it('Save sends one bulk write', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(within(row('Chandan Gurung')).getByRole('radio', { name: 'Late' }))
    expect(localStorage.getItem(`${QUEUE}:draft`)).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'Save attendance' }))
    await waitFor(() => expect(bulk).toHaveBeenCalledTimes(1))
    expect(bulk.mock.calls[0][0]).toMatchObject({ date: '2026-11-18', sectionId: 'sec-1' })
  })
})
