/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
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
let recordsFailed = false

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() }) }))
vi.mock('../../../../../../hooks/useSections', () => ({
  useSectionRoster: () => ({
    isLoading: false,
    data: {
      students: [
        { studentId: 's3', studentName: 'Cole Garner', studentNumber: 'S-169', rollNumber: '3' },
        { studentId: 's1', studentName: 'Abby Kent', studentNumber: 'S-141', rollNumber: '1' },
        { studentId: 's2', studentName: 'Ben Garner', studentNumber: 'S-174', rollNumber: '2' },
        { studentId: 's4', studentName: 'Dipa Reed', studentNumber: 'S-186', rollNumber: '4' },
      ],
    },
  }),
}))
vi.mock('../../../../../../hooks/useSectionAttendance', () => ({
  useSectionAttendanceRecords: () => ({ isLoading: false, isError: recordsFailed, data: recordsFailed ? undefined : records, refetch: vi.fn() }),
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
const saveBar = () => screen.getAllByRole('button', { name: /^Save (attendance|\d+ marks?)$/ })[0]

describe('Take attendance on a phone', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone(true)
    records = []
    locks = []
    offlineState = {}
    locksLoading = false
    recordsFailed = false
  })
  afterEach(async () => {
    cleanup()
    const i18n = initI18n()
    if (i18n.language !== 'en') await i18n.changeLanguage('en')
  })

  it('shows no roll and no Save while the saved marks could not be read', () => {
    recordsFailed = true
    render(<Harness />)
    expect(screen.getByText("Couldn't load this day's attendance in full, so nothing can be saved yet.")).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.queryAllByRole('button', { name: /^Save (attendance|\d+ marks?)$/ }).every((b) => b.hasAttribute('disabled'))).toBe(true)
  })

  it('starts everyone present, in roll order, with no desktop toolbar', () => {
    render(<Harness />)
    // One title rule (L-16, S3-20): the roll call says which class, and the back link names it too.
    expect(screen.getByRole('heading', { level: 1, name: 'Class 5 A attendance' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Class 5 A' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Class 5 A/ })).toBeInTheDocument()
    expect(saveBar()).toHaveTextContent('Save 4 marks')
    expect(screen.getByText('Everyone starts present.')).toBeInTheDocument()
    expect(screen.getByText("Tap A or L for anyone who isn't; ⋯ has Excused and Remote.", { exact: false })).toBeInTheDocument()
    const names = screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'))
    expect(names).toEqual(['Attendance for Abby Kent', 'Attendance for Ben Garner', 'Attendance for Cole Garner', 'Attendance for Dipa Reed'])
    for (const g of screen.getAllByRole('radiogroup')) expect(within(g).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('4 present · 0 absent · 0 late')).toBeInTheDocument()
    expect(screen.getByText('Not saved yet')).toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('goes to the day chosen without stepping back over it', async () => {
    const user = userEvent.setup()
    const onDay = vi.fn()
    const back = vi.spyOn(window.history, 'back')
    function Days() {
      const { t } = useAcademicsI18n()
      return <TakeAttendanceStep section={section} schoolId={SCHOOL} day="2026-11-18" today="2026-11-18" calendar="gregorian" canTake onBack={vi.fn()} onDay={onDay} t={t} />
    }
    render(<Days />)
    await user.click(screen.getByRole('button', { name: /change the day/i }))
    await waitFor(() => expect(window.history.state?.efSheet).toBeTruthy())
    await user.click(screen.getByRole('button', { name: /Yesterday/ }))
    expect(onDay).toHaveBeenCalledWith('2026-11-17')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(back).not.toHaveBeenCalled()
    back.mockRestore()
  })

  it('offers absence reasons once at save, then sends one bulk save', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(within(row('Ben Garner')).getByRole('radio', { name: 'Absent' }))
    await user.click(within(row('Dipa Reed')).getByRole('radio', { name: 'Absent' }))
    await user.click(within(row('Cole Garner')).getByRole('radio', { name: 'Late' }))
    expect(screen.getByText('1 present · 2 absent · 1 late')).toBeInTheDocument()

    await user.click(saveBar())
    expect(persistLocally).not.toHaveBeenCalled()
    const sheet = await screen.findByRole('dialog', { name: 'Reason for absence' })
    expect(within(sheet).getByText('You can save without a reason.')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Save without a reason' })).toBeEnabled()

    await user.click(within(within(sheet).getByRole('radiogroup', { name: 'Reason for Ben Garner' })).getByRole('radio', { name: 'Medical' }))
    await user.click(within(within(sheet).getByRole('radiogroup', { name: 'Reason for Dipa Reed' })).getByRole('radio', { name: 'Other' }))
    await user.click(within(sheet).getByRole('button', { name: 'Save 4 marks' }))

    expect(persistLocally).toHaveBeenCalledTimes(1)
    expect(persistLocally).toHaveBeenCalledWith([
      { studentId: 's3', status: 'late', notes: '', excuseReason: undefined, expectedVersion: 0 },
      { studentId: 's1', status: 'present', notes: '', excuseReason: undefined, expectedVersion: 0 },
      { studentId: 's2', status: 'absent', notes: '', excuseReason: 'medical', expectedVersion: 0 },
      { studentId: 's4', status: 'absent', notes: '', excuseReason: 'other', expectedVersion: 0 },
    ])
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('saves an absence without a reason when the teacher says so', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(within(row('Ben Garner')).getByRole('radio', { name: 'Absent' }))
    await user.click(saveBar())
    await user.click(within(await screen.findByRole('dialog', { name: 'Reason for absence' })).getByRole('button', { name: 'Save without a reason' }))
    expect(persistLocally).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ studentId: 's2', status: 'absent', excuseReason: undefined })]))
  })

  it('does not ask again about an absence already saved without a reason', async () => {
    records = [
      { studentId: 's1', status: 'present' },
      { studentId: 's2', status: 'absent' },
      { studentId: 's3', status: 'present' },
      { studentId: 's4', status: 'present' },
    ]
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: "Change this day's attendance" }))
    await user.click(within(row('Cole Garner')).getByRole('radio', { name: 'Late' }))
    await user.click(saveBar())
    expect(screen.queryByRole('dialog', { name: 'Reason for absence' })).not.toBeInTheDocument()
    expect(persistLocally).toHaveBeenCalledTimes(1)
  })

  it('holds Save until it knows which students another classroom already marked', () => {
    locksLoading = true
    render(<Harness />)
    expect(within(row('Abby Kent')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
    expect(saveBar()).toBeDisabled()
  })

  it('never clears a mark when the chosen segment is tapped again', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(within(row('Abby Kent')).getByRole('radio', { name: 'Present' }))
    expect(within(row('Abby Kent')).getByRole('radio', { name: 'Present' })).toHaveAttribute('aria-checked', 'true')
  })

  it('a row another class marked says where, and still takes this class\'s own mark (edforge#1748)', () => {
    locks = [{ studentId: 's2', lockedBySectionId: 'other', lockedBySectionName: 'Science 7A', status: 'present' }]
    render(<Harness />)
    expect(screen.getByText('Roll 2 · present in Science 7A')).toBeInTheDocument()
    expect(screen.getByRole('radiogroup', { name: 'Attendance for Ben Garner' })).toBeInTheDocument()
    expect(screen.getByText('4 present · 0 absent · 0 late')).toBeInTheDocument()
    expect(saveBar()).toHaveTextContent('Save 4 marks')
  })

  it('loads a saved day exactly as saved, with nothing to send', () => {
    records = [
      { studentId: 's1', status: 'present' },
      { studentId: 's2', status: 'absent', excuseReason: 'medical' },
      { studentId: 's3', status: 'present' },
      { studentId: 's4', status: 'present' },
    ]
    render(<Harness />)
    expect(screen.getByText('Roll 2 · Absent · Medical')).toBeInTheDocument()
    // Saved (P-5 board 4): pills, the counts and Change; nothing to send, so no save bar.
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
    expect(screen.getAllByText('3 present · 1 absent · 0 late').length).toBeGreaterThan(0)
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Save / })).not.toBeInTheDocument()
  })

  it('Change turns the saved pills back into marks', async () => {
    records = [
      { studentId: 's1', status: 'present' },
      { studentId: 's2', status: 'absent', excuseReason: 'medical' },
      { studentId: 's3', status: 'present' },
      { studentId: 's4', status: 'present' },
    ]
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: "Change this day's attendance" }))
    expect(within(row('Ben Garner')).getByRole('radio', { name: 'Absent' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByText('This day is saved. Change a mark, then save again.')).toBeInTheDocument()
    expect(saveBar()).toBeDisabled()
  })

  it('says plainly when the save is kept on this phone', () => {
    offlineState = {
      isOnline: false,
      saveStatus: 'offline',
      pending: [
        { studentId: 's1', status: 'present', notes: '' },
        { studentId: 's2', status: 'absent', notes: '', excuseReason: 'medical' },
        { studentId: 's3', status: 'present', notes: '' },
        { studentId: 's4', status: 'present', notes: '' },
      ],
    }
    render(<Harness />)
    expect(screen.getByRole('heading', { name: 'Attendance not sent yet' })).toBeInTheDocument()
    expect(screen.getByText('Ben Garner')).toBeInTheDocument()
    expect(screen.getByText('Absent · Medical')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try sending now' })).toBeEnabled()
  })

  it('reads in Nepali with Devanagari letters', async () => {
    await initI18n().changeLanguage('ne')
    render(<Harness />)
    const g = screen.getByRole('radiogroup', { name: 'Abby Kent को हाजिरी' })
    expect(within(g).getAllByRole('radio').map((r) => r.textContent)).toEqual(['उ', 'अ', 'ढि'])
  })
})
