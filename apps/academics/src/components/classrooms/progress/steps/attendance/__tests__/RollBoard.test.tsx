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

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }) }))
const FOUR = [
  { studentId: 's3', studentName: 'Chandan Gurung', studentNumber: 'S-207', rollNumber: '3' },
  { studentId: 's1', studentName: 'Aafrin Khatun', studentNumber: 'S-019', rollNumber: '1' },
  { studentId: 's2', studentName: 'Bikash Gurung', studentNumber: 'S-226', rollNumber: '2' },
  { studentId: 's4', studentName: 'Dipa Rai', studentNumber: 'S-301', rollNumber: '4' },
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
  usePresenceLocks: () => (locksLoading ? { isLoading: true, data: undefined } : { data: { locks } }),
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

const columns = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>('[data-roll-column]'))
const names = (column: HTMLElement) => within(column).getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label')?.replace('Attendance for ', ''))

describe('Roll call: the large group board (S11-04)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    roster = group(40)
    records = []
    locks = []
    offlineState = {}
    locksLoading = false
  })
  afterEach(async () => {
    const i18n = initI18n()
    if (i18n.language !== 'en') await i18n.changeLanguage('en')
  })

  describe('wide screens', () => {
    beforeEach(() => setPhone(false))

    it('lays 40 students in two balanced columns, filled top-down by roll', () => {
      const { container } = render(<Harness />)
      const [left, right] = columns(container)
      expect(columns(container)).toHaveLength(2)
      expect(names(left)).toHaveLength(20)
      expect(names(right)).toHaveLength(20)
      expect(names(left)[0]).toBe('Student 01')
      expect(names(left)[19]).toBe('Student 20')
      expect(names(right)[0]).toBe('Student 21')
      expect(names(right)[19]).toBe('Student 40')
    })

    it('an odd group puts the extra row on the left', () => {
      roster = group(31)
      const { container } = render(<Harness />)
      const [left, right] = columns(container)
      expect(names(left)).toHaveLength(16)
      expect(names(right)).toHaveLength(15)
    })

    it('search narrows both columns but the counts stay whole-class, and a hidden mark survives', async () => {
      const user = userEvent.setup()
      const { container } = render(<Harness />)
      await user.click(within(row('Student 33')).getByRole('radio', { name: 'Late' }))
      expect(screen.getByText('39 present · 0 absent · 1 late')).toBeInTheDocument()

      const search = screen.getByPlaceholderText('Search 40 students')
      await user.type(search, 'Student 1')
      // Students 10–19: ten rows over two columns.
      expect(columns(container).flatMap(names)).toHaveLength(10)
      expect(screen.queryByRole('radiogroup', { name: 'Attendance for Student 33' })).not.toBeInTheDocument()
      expect(screen.getByText('39 present · 0 absent · 1 late')).toBeInTheDocument()

      await user.clear(search)
      expect(within(row('Student 33')).getByRole('radio', { name: 'Late' })).toHaveAttribute('aria-checked', 'true')
    })

    it('says so when no student matches', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      await user.type(screen.getByPlaceholderText('Search 40 students'), 'nobody')
      expect(screen.getByText('No student matches the search.')).toBeInTheDocument()
      expect(screen.getByText('40 present · 0 absent · 0 late')).toBeInTheDocument()
    })

    it('ArrowDown runs down the left column, then on to the right', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      within(row('Student 20')).getByRole('radio', { name: 'Present' }).focus()
      await user.keyboard('{ArrowDown}a')
      expect(within(row('Student 21')).getByRole('radio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
    })
  })

  describe('phone', () => {
    beforeEach(() => setPhone(true))

    it('keeps one list', () => {
      const { container } = render(<Harness />)
      expect(columns(container)).toHaveLength(0)
      expect(screen.getAllByRole('radiogroup')).toHaveLength(40)
    })
  })
})
