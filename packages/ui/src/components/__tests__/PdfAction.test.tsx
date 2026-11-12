import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PdfAction } from '../PdfAction'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function mark(button: HTMLElement) {
  return button.querySelector('[data-file-mark]') as HTMLElement
}

describe('PdfAction', () => {
  it('labels the button and draws the PDF mark at rest', () => {
    render(<PdfAction label="Invoice PDF" />)
    const button = screen.getByRole('button', { name: 'Invoice PDF' })
    expect(mark(button).getAttribute('data-file-mark')).toBe('pdf')
    expect(mark(button).getAttribute('data-state')).toBe('rest')
    expect(mark(button).getAttribute('aria-hidden')).toBe('true')
  })

  it('names an icon by its aria-label, with no visible text', () => {
    render(<PdfAction size="icon" aria-label="Download invoice INV-1 as PDF" label="ignored" />)
    const button = screen.getByRole('button', { name: 'Download invoice INV-1 as PDF' })
    expect(button.textContent).toBe('')
  })

  it('calls onClick', async () => {
    const onClick = vi.fn()
    render(<PdfAction label="Receipt PDF" onClick={onClick} />)
    await userEvent.click(screen.getByRole('button', { name: 'Receipt PDF' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('says it is busy and ignores clicks while pending', async () => {
    const onClick = vi.fn()
    render(<PdfAction label="Invoice PDF" pendingLabel="Preparing…" pending onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'Preparing…' })
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(mark(button).getAttribute('data-state')).toBe('busy')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('shows a tick for a moment when the file arrives, then rests', () => {
    vi.useFakeTimers()
    const { rerender } = render(<PdfAction label="Invoice PDF" doneLabel="Downloaded" pending />)
    rerender(<PdfAction label="Invoice PDF" doneLabel="Downloaded" pending={false} />)
    const button = screen.getByRole('button', { name: 'Downloaded' })
    expect(mark(button).getAttribute('data-state')).toBe('done')
    act(() => {
      vi.advanceTimersByTime(1300)
    })
    expect(mark(screen.getByRole('button', { name: 'Invoice PDF' })).getAttribute('data-state')).toBe('rest')
  })

  it('shows no tick when the attempt failed', () => {
    const { rerender } = render(<PdfAction label="Invoice PDF" pending />)
    rerender(<PdfAction label="Invoice PDF" pending={false} failed />)
    expect(mark(screen.getByRole('button', { name: 'Invoice PDF' })).getAttribute('data-state')).toBe('rest')
  })

  it('stays focusable when unavailable, says why, and does not fire', async () => {
    const onClick = vi.fn()
    render(<PdfAction label="Invoice PDF" disabled disabledReason="Issue the invoice first" onClick={onClick} />)
    const button = screen.getByRole('button', { name: /Invoice PDF/ })
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.getAttribute('title')).toBe('Issue the invoice first')
    expect(screen.getByText('Issue the invoice first')).toBeTruthy()
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('draws a printer for the print kind', () => {
    render(<PdfAction kind="print" label="Print / Save as PDF" />)
    expect(mark(screen.getByRole('button', { name: 'Print / Save as PDF' })).getAttribute('data-file-mark')).toBe('print')
  })
})
