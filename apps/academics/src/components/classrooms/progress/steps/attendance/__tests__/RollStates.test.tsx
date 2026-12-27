/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../../../lib/i18n'
import { TakeAttendanceStep } from '../../TakeAttendanceStep'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const persistLocally = vi.fn()
const save = vi.fn(() => Promise.resolve())
let records: Array<{ studentId: string; status: string; excuseReason?: string; notes?: string }> = []
let locks: Array<{ studentId: string; lockedBySectionId: string; lockedBySectionName?: string; status: string }> = []
let offlineState: Record<string, unknown> = {}
let locksLoading = false
let locksError = false

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }) }))
const FOUR = [
  { studentId: 's3', studentName: 'Cole Garner', studentNumber: 'S-169', rollNumber: '3' },
  { studentId: 's1', studentName: 'Abby Kent', studentNumber: 'S-141', rollNumber: '1' },
  { studentId: 's2', studentName: 'Ben Garner', studentNumber: 'S-174', rollNumber: '2' },
  { studentId: 's4', studentName: 'Dipa Reed', studentNumber: 'S-186', rollNumber: '4' },
]
let roster = FOUR
const group = (n: number) => Array.from({ length: n }, (_, i) => ({ studentId: `g${i + 1}`, studentName: `Student ${String(i + 1).padStart(2, '0')}`, studentNumber: `G-${i + 1}`, rollNumber: String(i + 1) }))
vi.mock('../../../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({ isLoading: false, data: { students: roster } }),
}))
vi.mock('../../../../../../hooks/useSectionAttendance', () => ({
  useSectionAttendanceRecords: () => ({ isLoading: false, data: records }),
  useRecordBulkSectionAttendance: () => ({ mutateAsync: vi.fn() }),
  useClearSectionAttendance: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../../../../hooks/useAttendance', () => ({
  useCalendarDate: () => ({ data: { isInstructionalDay: true } }),
  useAttendancePolicy: () => ({ data: { effectiveMode: 'daily_presence' } }),
  usePresenceLocks: () => (locksError ? { isError: true, data: undefined, refetch: vi.fn() } : locksLoading ? { isLoading: true, data: undefined } : { data: { locks } }),
}))
vi.mock('../../../../../../hooks/useOfflineAttendance', () => ({
  useOfflineAttendance: () => ({ saveStatus: 'idle', isOnline: true, persistLocally, save, keepDraft: vi.fn(), dropDraft: vi.fn(), clearSaved: vi.fn(), draft: null, pending: null, savedAt: null, lastAttemptAt: null, ...offlineState }),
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

const SAVED = [
  { studentId: 's1', status: 'present' },
  { studentId: 's2', status: 'absent', excuseReason: 'medical' },
  { studentId: 's3', status: 'remote' },
  { studentId: 's4', status: 'present' },
]

describe('Roll call: marked and saved states, search above 30 (S11-03)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    roster = FOUR
    records = []
    locks = []
    offlineState = {}
    locksLoading = false
    locksError = false
  })
  afterEach(async () => {
    const i18n = initI18n()
    if (i18n.language !== 'en') await i18n.changeLanguage('en')
  })

  describe('wide screens', () => {
    beforeEach(() => setPhone(false))

    it('is a task screen: day and count above "{classroom} attendance", everyone starts present, no toolbar', () => {
      render(<Harness />)
      expect(screen.getByRole('heading', { level: 1, name: 'Class 5 A attendance' })).toBeInTheDocument()
      expect(screen.getByText(/· 4 students$/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Class 5 A' })).toBeInTheDocument()
      expect(screen.getByText('Everyone starts present.')).toBeInTheDocument()
      for (const g of screen.getAllByRole('radiogroup')) expect(within(g).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
      // The filter chips, sort, view switch and bulk bar are gone; the bulk marks live in the head menu.
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Sort/ })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'More actions' })).toBeInTheDocument()
      expect(screen.getByText('Not saved yet. Saving marks the class as taken; until then it is kept on this device.')).toBeInTheDocument()
    })

    it('marked: an absent row asks its reason under the name', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      await user.click(within(row('Ben Garner')).getByRole('radio', { name: 'Absent' }))
      expect(screen.getByText('3 present · 1 absent · 0 late')).toBeInTheDocument()
      // No box opens in the row: a row that grows would put the next tap on another child.
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Reason for Ben Garner' }))
      expect(screen.getByRole('dialog')).toHaveTextContent('Ben Garner')
    })

    it('saved: the time and counts, rows as pills, and Change', async () => {
      records = SAVED
      offlineState = { savedAt: new Date('2026-11-18T10:47:00').getTime() }
      const user = userEvent.setup()
      render(<Harness />)
      expect(screen.getByRole('status')).toHaveTextContent(/^Saved at/)
      expect(screen.getByText('· 3 present (1 remote) · 1 absent · 0 late')).toBeInTheDocument()
      expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
      expect(screen.getAllByText('Present')).toHaveLength(2)
      expect(screen.getByText('Absent')).toBeInTheDocument()
      expect(screen.getByText('Remote')).toBeInTheDocument()
      expect(screen.getByText('Roll 2 · Medical')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Save attendance' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: "Change this day's attendance" }))
      expect(within(row('Ben Garner')).getByRole('radio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
      expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
    })

    it('a failed locks read offers no roll to save: the server would take a mark another classroom holds', () => {
      locksError = true
      render(<Harness />)
      expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Save attendance' })).toBeDisabled()
      expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    })

    it('shows no search at 30 students', () => {
      roster = group(30)
      render(<Harness />)
      expect(screen.getAllByRole('radiogroup')).toHaveLength(30)
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    })

    it('shows search above 30, and it narrows the rows', async () => {
      roster = group(31)
      const user = userEvent.setup()
      render(<Harness />)
      const search = screen.getByPlaceholderText('Search 31 students')
      await user.type(search, 'Student 07')
      expect(screen.getAllByRole('radiogroup')).toHaveLength(1)
    })
  })

  describe('phone', () => {
    beforeEach(() => setPhone(true))

    it('shows no search at 30 and a search above 30', () => {
      roster = group(30)
      const { unmount } = render(<Harness />)
      expect(screen.queryByPlaceholderText(/Search \d+ students/)).not.toBeInTheDocument()
      unmount()
      roster = group(31)
      render(<Harness />)
      expect(screen.getByPlaceholderText('Search 31 students')).toBeInTheDocument()
    })

    it('says the day and how many students under the title', () => {
      render(<Harness />)
      expect(screen.getByText('4 students')).toBeInTheDocument()
    })
  })
})
