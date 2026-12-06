/**
 * The new-year form names the year in the school's calendar (#752 CAL-4) and
 * opens the end-date picker a year after the chosen start, not on this month
 * (#752 CAL-13).
 */
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@/components/settings/academic-setup/FirstYearFreezeNote', () => ({ FirstYearFreezeNote: () => null }))
vi.mock('@edforge/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  // A stand-in picker: shows the day it would open on, and picks the day it is told to.
  DateInput: ({ label, today, onChange }: { label: string; today?: string; onChange: (iso: string) => void }) => (
    <div data-testid={label} data-opens-on={today ?? ''}>
      <button type="button" onClick={() => onChange((window as unknown as { pick: string }).pick)}>{`pick ${label}`}</button>
    </div>
  ),
}))

import { CreateAcademicYearModal, defaultYearName } from '../YearModals'

const pick = (label: string, iso: string) => {
  ;(window as unknown as { pick: string }).pick = iso
  fireEvent.click(screen.getByRole('button', { name: `pick ${label}` }))
}

describe('defaultYearName (CAL-4)', () => {
  it('names a Bikram Sambat year by its BS year, a Gregorian one by its AD years', () => {
    expect(defaultYearName('2026-04-14', '2027-04-13', 'bikram_sambat')).toBe('2083')
    expect(defaultYearName('2026-04-14', '2027-04-14', 'bikram_sambat')).toBe('2083-2084')
    expect(defaultYearName('2026-08-15', '2027-06-15', 'gregorian')).toBe('2026-2027')
    expect(defaultYearName('2026-01-05', '2026-12-18', 'gregorian')).toBe('2026')
  })
})

describe('CreateAcademicYearModal', () => {
  const open = (calendarSystem: string) =>
    render(<CreateAcademicYearModal isOpen onClose={vi.fn()} onSubmit={vi.fn()} isLoading={false} schoolId="s1" calendarSystem={calendarSystem} />)

  it('opens the end picker on the start’s last day of the year, and names the BS year (CAL-13, CAL-4)', () => {
    open('bikram_sambat')
    expect(screen.getByTestId('academicSetup.fields.endDate')).toHaveAttribute('data-opens-on', '')
    pick('academicSetup.fields.startDate', '2026-04-14')
    // 1 Baishakh 2083 + 364 days = 30 Chaitra 2083 (13 Apr 2027).
    expect(screen.getByTestId('academicSetup.fields.endDate')).toHaveAttribute('data-opens-on', '2027-04-13')
    pick('academicSetup.fields.endDate', '2027-04-13')
    expect(screen.getByPlaceholderText('academicSetup.yearModal.bsPlaceholder')).toHaveValue('2083')
  })

  it('opens the start picker a year before an end chosen first', () => {
    open('gregorian')
    pick('academicSetup.fields.endDate', '2027-06-15')
    expect(screen.getByTestId('academicSetup.fields.startDate')).toHaveAttribute('data-opens-on', '2026-06-16')
    pick('academicSetup.fields.startDate', '2026-08-15')
    expect(screen.getByPlaceholderText('academicSetup.yearModal.adPlaceholder')).toHaveValue('2026-2027')
  })
})
