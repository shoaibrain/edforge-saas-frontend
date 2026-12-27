/**
 * Statement ▾: one compact bar — period chips, the period's name, Download.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => {
  class StatementTooLongError extends Error {
    constructor(readonly lineCount: number, readonly maxLines: number) {
      super('too long')
    }
  }
  return {
    mutate: vi.fn(),
    isPending: false,
    error: null as unknown,
    variables: undefined as { from?: string; to?: string } | undefined,
    loaded: {} as Record<string, number>,
    statementParams: [] as unknown[],
    StatementTooLongError,
  }
})

vi.mock('@edforge/finance-services', () => ({
  STATEMENT_PDF_MAX_LINES: 1000,
  StatementTooLongError: h.StatementTooLongError,
  useCurrentAcademicYear: () => ({ data: null }),
  useAccountStatement: (_s: string, _a: string, params: { from: string; to: string }, options: unknown) => {
    h.statementParams.push(options)
    const lines = h.loaded[`${params.from}..${params.to}`]
    return { data: lines === undefined ? undefined : { lines: Array.from({ length: lines }) } }
  },
  useDownloadStatementPdf: () => ({ mutate: h.mutate, isPending: h.isPending, error: h.error, variables: h.variables }),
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
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.lines !== undefined ? `${k}:${o.lines}/${o.max}` : k),
    i18n: { language: 'en' },
  }),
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
    h.error = null
    h.variables = undefined
    h.loaded = {}
    h.statementParams = []
  })
  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('opens rightward from a button on the left, so it stays clear of the side menu', () => {
    const rect = vi.spyOn(HTMLButtonElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 300, right: 420, top: 200, bottom: 240 } as DOMRect)
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(500)
    const bar = openBar()
    expect(bar.style.left).toBe('300px')
    expect(bar.style.right).toBe('')
    rect.mockRestore()
    width.mockRestore()
  })

  it('opens one bar with this month chosen and focused, named for the period', () => {
    openBar()
    expect(chip('thisMonth').getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(chip('thisMonth'))
    expect(screen.getByText('November 2026')).toBeTruthy()
    expect(chip('lastMonth').getAttribute('title')).toBe('Oct 1, 2026 – Oct 31, 2026 · October 2026')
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

  describe('a period too long for one PDF', () => {
    const NOV = { from: '2026-11-01', to: '2026-11-12' }
    const OCT = { from: '2026-10-01', to: '2026-10-31' }

    it('only reads the statement already loaded, never fetching one', () => {
      openBar()
      expect(h.statementParams.every((o) => (o as { enabled: boolean }).enabled === false)).toBe(true)
    })

    it('warns before downloading when the loaded statement has more lines than a PDF holds', () => {
      h.loaded[`${NOV.from}..${NOV.to}`] = 1001
      openBar()
      expect(screen.getByRole('alert').textContent).toContain('studentAccount.statement.tooLong:1001/1000')
      expect(downloadButton().getAttribute('aria-disabled')).toBe('true')
      fireEvent.click(downloadButton())
      expect(h.mutate).not.toHaveBeenCalled()
    })

    it('lets a loaded statement at the cap download', () => {
      h.loaded[`${NOV.from}..${NOV.to}`] = 1000
      openBar()
      expect(screen.queryByRole('alert')).toBeNull()
      fireEvent.click(downloadButton())
      expect(h.mutate).toHaveBeenCalled()
    })

    it("explains the server's refusal and offers the other presets", () => {
      h.error = new h.StatementTooLongError(1240, 1000)
      h.variables = NOV
      openBar()
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toContain('studentAccount.statement.tooLong:1240/1000')
      fireEvent.click(screen.getByRole('button', { name: 'studentAccount.statementPicker.chips.lastMonth' }))
      expect(chip('lastMonth').getAttribute('aria-checked')).toBe('true')
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('does not carry a refusal over to another period', () => {
      h.error = new h.StatementTooLongError(1240, 1000)
      h.variables = OCT
      openBar()
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })
})
