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
vi.mock('../../../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({
    isLoading: false,
    data: {
      students: [
        { studentId: 's3', studentName: 'Chandan Gurung', studentNumber: 'S-207', rollNumber: '3' },
        { studentId: 's1', studentName: 'Aafrin Khatun', studentNumber: 'S-019', rollNumber: '1' },
        { studentId: 's2', studentName: 'Bikash Gurung', studentNumber: 'S-226', rollNumber: '2' },
        { studentId: 's4', studentName: 'Dipa Rai', studentNumber: 'S-301', rollNumber: '4' },
      ],
    },
  }),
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
  useOfflineAttendance: () => ({ saveStatus: 'idle', isOnline: true, persistLocally, save, pending: null, savedAt: null, lastAttemptAt: null, ...offlineState }),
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

const more = (name: string) => screen.getByRole('button', { name: new RegExp(`^More marks for ${name}`) })

describe('Roll call: P, A, L on the row; Excused, Remote and a note behind ⋯ (S11-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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

    it('shows only P, A and L on each row, with no per-row E, R or note field', () => {
      render(<Harness />)
      for (const g of screen.getAllByRole('radiogroup')) {
        expect(within(g).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Present', 'Absent', 'Late'])
      }
      expect(screen.queryByRole('button', { name: 'Add a note' })).not.toBeInTheDocument()
      expect(screen.queryByRole('textbox', { name: /Note for/ })).not.toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: /^More marks for / })).toHaveLength(4)
    })

    it('opens a menu beside the row; Excused closes it, shows E and is counted apart', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      await user.click(more('Aafrin Khatun'))
      const menu = screen.getByRole('dialog', { name: 'Aafrin Khatun · Roll 1' })
      expect(within(menu).getAllByRole('menuitemradio').map((i) => i.textContent)).toEqual([
        expect.stringContaining('Absent with permission; counted apart'),
        expect.stringContaining('Joined from home; counts as present'),
      ])
      expect(within(menu).getByRole('menuitem', { name: /Add a note/ })).toBeInTheDocument()
      await user.click(within(menu).getByRole('menuitemradio', { name: /Excused/ }))
      expect(screen.queryByRole('dialog', { name: 'Aafrin Khatun · Roll 1' })).not.toBeInTheDocument()
      expect(more('Aafrin Khatun')).toHaveAccessibleName('More marks for Aafrin Khatun: Excused')
      expect(more('Aafrin Khatun')).toHaveTextContent('E')
      expect(screen.getByText(/0 present · 0 absent · 0 late · 1 excused/)).toBeInTheDocument()
      // Excused asks a reason, like an absence.
      expect(screen.getByRole('button', { name: 'Reason for Aafrin Khatun' })).toBeInTheDocument()
    })

    it('Remote shows R and counts as present, told apart', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      await user.click(within(row('Aafrin Khatun')).getByRole('radio', { name: 'Present' }))
      await user.click(more('Bikash Gurung'))
      await user.click(screen.getByRole('menuitemradio', { name: /Remote/ }))
      expect(more('Bikash Gurung')).toHaveTextContent('R')
      expect(screen.getByText(/^2 present \(1 remote\) · 0 absent · 0 late/)).toBeInTheDocument()
      // Choosing the mark already on goes back to present.
      await user.click(more('Bikash Gurung'))
      expect(screen.getByRole('menuitemradio', { name: /Remote/ })).toHaveAttribute('aria-checked', 'true')
      await user.click(screen.getByRole('menuitemradio', { name: /Remote/ }))
      expect(within(row('Bikash Gurung')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
      expect(screen.getByText(/^2 present · 0 absent · 0 late/)).toBeInTheDocument()
    })

    it('keeps the E and R keys, and Escape closes the menu', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      within(row('Chandan Gurung')).getByRole('radio', { name: 'Present' }).focus()
      await user.keyboard('r')
      expect(more('Chandan Gurung')).toHaveAccessibleName('More marks for Chandan Gurung: Remote')
      expect(screen.getByText(/E, R and a note are behind ⋯/)).toBeInTheDocument()
      await user.click(more('Dipa Rai'))
      expect(screen.getByRole('dialog', { name: 'Dipa Rai · Roll 4' })).toBeInTheDocument()
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('dialog', { name: 'Dipa Rai · Roll 4' })).not.toBeInTheDocument()
    })

    it('adds a note from the menu and sends it with the save', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      await user.click(within(row('Aafrin Khatun')).getByRole('radio', { name: 'Present' }))
      await user.click(more('Aafrin Khatun'))
      await user.click(screen.getByRole('menuitem', { name: /Add a note/ }))
      await user.type(screen.getByRole('textbox', { name: 'Note for Aafrin Khatun' }), 'Came with a parent')
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('button', { name: 'Save attendance' }))
      expect(persistLocally).toHaveBeenCalledWith([{ studentId: 's1', status: 'present', notes: 'Came with a parent', excuseReason: undefined }])
    })

    it('a row another classroom holds can be Excused but not Remote', async () => {
      locks = [{ studentId: 's2', lockedBySectionId: 'other', lockedBySectionName: 'Science 7A', status: 'present' }]
      const user = userEvent.setup()
      render(<Harness />)
      await user.click(more('Bikash Gurung'))
      expect(screen.getByRole('menuitemradio', { name: /Remote/ })).toBeDisabled()
      expect(screen.getByRole('menuitemradio', { name: /Excused/ })).toBeEnabled()
    })
  })

  describe('phone', () => {
    beforeEach(() => setPhone(true))

    it('shows P, A, L and a ⋯ per row; the ⋯ sheet sets Remote and closes', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      for (const g of screen.getAllByRole('radiogroup')) {
        expect(within(g).getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Present', 'Absent', 'Late'])
      }
      await user.click(more('Bikash Gurung'))
      const sheet = await screen.findByRole('dialog', { name: 'Bikash Gurung · Roll 2' })
      expect(within(sheet).getByText('Joined from home; counts as present')).toBeInTheDocument()
      expect(within(sheet).getByText('Seen by the class teacher and the office')).toBeInTheDocument()
      await user.click(within(sheet).getByText('Remote'))
      expect(screen.queryByRole('dialog', { name: 'Bikash Gurung · Roll 2' })).not.toBeInTheDocument()
      expect(more('Bikash Gurung')).toHaveAccessibleName('More marks for Bikash Gurung: Remote')
      expect(screen.getByText('4 present (1 remote) · 0 absent · 0 late')).toBeInTheDocument()
    })

    it('Excused from the sheet is counted apart from absent', async () => {
      const user = userEvent.setup()
      render(<Harness />)
      await user.click(more('Dipa Rai'))
      await user.click(within(await screen.findByRole('dialog', { name: 'Dipa Rai · Roll 4' })).getByText('Excused'))
      expect(more('Dipa Rai')).toHaveTextContent('E')
      expect(screen.getByText('3 present · 0 absent · 0 late · 1 excused')).toBeInTheDocument()
    })
  })
})
