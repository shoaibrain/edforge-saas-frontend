/**
 * Statement ▾: one compact bar — period chips, the period's name, Download.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }))

vi.mock('@edforge/finance-services', () => ({
  useCurrentAcademicYear: () => ({ data: null }),
  useDownloadStatementPdf: () => ({ mutate: h.mutate, isPending: h.isPending }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({
    currency: 'NPR',
    calendarSystem: 'gregorian',
    dateFormat: 'MM/DD/YYYY',
    enableDualDateDisplay: false,
    locale: 'en-US',
  }),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))

import { StatementDownload } from '../StatementDownload'

function openBar() {
  render(<StatementDownload schoolId="school-a" accountId="acc-1" studentName="Aarohi Jaiswal" />)
  fireEvent.click(screen.getByRole('button', { name: /studentAccount.statementPicker.short/ }))
  return screen.getByRole('dialog', { name: 'studentAccount.statementPicker.title' })
}

const chip = (key: string) => screen.getByRole('radio', { name: `studentAccount.statementPicker.chips.${key}` })
const downloadButton = () => screen.getByRole('button', { name: /studentAccount.statementPicker.download/ })

describe('StatementDownload', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-12T10:00:00'))
    h.mutate.mockReset()
    h.isPending = false
  })
  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('opens one bar with this month chosen and focused, named for the period', () => {
    openBar()
    expect(chip('thisMonth').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(chip('thisMonth'))
    expect(screen.getByText('November 2026')).toBeTruthy()
    expect(chip('lastMonth').getAttribute('title')).toBe('10/01/2026 – 10/31/2026 · October 2026')
  })

  it("downloads the chosen period's statement", () => {
    openBar()
    fireEvent.click(chip('lastMonth'))
    fireEvent.click(downloadButton())
    expect(h.mutate).toHaveBeenCalledWith(
      { schoolId: 'school-a', accountId: 'acc-1', from: '2026-10-01', to: '2026-10-31', studentName: 'Aarohi Jaiswal' },
      expect.anything(),
    )
  })

  it('moves between periods with the arrow keys', () => {
    openBar()
    fireEvent.keyDown(chip('thisMonth'), { key: 'ArrowRight' })
    expect(chip('lastMonth').getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(chip('lastMonth'), { key: 'ArrowLeft' })
    fireEvent.keyDown(chip('thisMonth'), { key: 'ArrowLeft' })
    expect(chip('custom').getAttribute('aria-checked')).toBe('true')
  })

  it('asks for dates before downloading a chosen range', () => {
    openBar()
    fireEvent.click(chip('custom'))
    expect(screen.getByLabelText('studentAccount.statement.from')).toBeTruthy()
    expect(screen.queryByText('November 2026')).toBeNull()
    expect(downloadButton().getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(downloadButton())
    expect(h.mutate).not.toHaveBeenCalled()
  })

  it('closes on Escape and gives focus back to the button', () => {
    openBar()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /studentAccount.statementPicker.short/ }))
  })

  it('says it is preparing while the PDF is made', () => {
    h.isPending = true
    openBar()
    expect(screen.getByRole('button', { name: /studentAccount.statementPicker.preparing/ }).getAttribute('aria-busy')).toBe('true')
  })
})
