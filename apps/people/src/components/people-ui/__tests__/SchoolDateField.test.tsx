/**
 * CAL-10 — a staff date of birth on a Bikram Sambat school: the calendar
 * opens about 30 years back (not on this month), no day after today can be
 * picked, and the date can be typed as YYYY/MM/DD (Latin or Nepali digits),
 * with the reason in Nepali when it can't be read.
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { bsToGregorian, gregorianToBs } from '@aibrains/shared-types'
import { SchoolDateField } from '../SchoolDateField'
import type * as DateUtils from '@edforge/date-utils'

const TODAY = '2026-12-05'
vi.mock('@edforge/date-utils', async (importOriginal) => ({
  ...(await importOriginal<typeof DateUtils>()),
  useSchoolDate: () => ({ today: TODAY, calendar: 'bikram_sambat' }),
}))

const i18n = initI18n()
afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('en')
})

const open = () => fireEvent.click(screen.getByRole('button', { name: /Date of birth/ }))

describe('SchoolDateField (staff date of birth)', () => {
  it('opens about 30 years back and takes a typed BS date', () => {
    const onChange = vi.fn()
    render(<SchoolDateField label="Date of birth" id="dob" value="" onChange={onChange} defaultYearsBack={30} pastOnly />)
    open()
    const year = gregorianToBs(TODAY).year - 30
    expect((screen.getByRole('combobox', { name: 'Year' }) as HTMLSelectElement).value).toBe(String(year))
    const typed = screen.getByLabelText('Type the date (BS)')
    fireEvent.change(typed, { target: { value: '2050/02/31' } })
    fireEvent.keyDown(typed, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith(bsToGregorian(2050, 2, 31))
  })

  it('says why a date past the month end is refused, in Nepali', async () => {
    await i18n.changeLanguage('ne')
    const onChange = vi.fn()
    render(<SchoolDateField label="Date of birth" id="dob" value="" onChange={onChange} defaultYearsBack={30} pastOnly />)
    open()
    const typed = screen.getByLabelText('मिति टाइप गर्नुहोस् (वि.सं.)')
    fireEvent.change(typed, { target: { value: '२०८३/०८/३०' } })
    fireEvent.keyDown(typed, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('२०८३ मंसिर मा २९ दिन छन्।')
  })

  it('without defaultYearsBack (an appointment date) opens on this month, as before', () => {
    render(<SchoolDateField label="Date of birth" id="dob" value="" onChange={vi.fn()} />)
    open()
    expect((screen.getByRole('combobox', { name: 'Year' }) as HTMLSelectElement).value).toBe(String(gregorianToBs(TODAY).year))
  })
})
