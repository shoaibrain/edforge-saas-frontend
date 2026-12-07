/**
 * Bill students' dock (#976 QA P1-3): on a phone only the total, why it
 * can't issue yet (in full) and the two actions stay pinned; when it falls
 * due and the earlier balance sit in the page, so the bar stays compact.
 * On a tablet or desktop the one bar keeps everything.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const h = vi.hoisted(() => ({ phone: false }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => h.phone }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.month ? `${k} ${String(o.month)}` : k), i18n: { language: 'en' } }),
}))

import { BillDock, type BillDockProps } from '../BillDock'

const HINT = 'Pick who to bill, then the fees to bill them for, before issuing.'
const props: BillDockProps = {
  due: '15 Poush 2083',
  dueAd: '30 Dec',
  preset: 'in15',
  onPreset: vi.fn(),
  monthName: 'Poush',
  showEarlier: false,
  onShowEarlier: vi.fn(),
  total: 'NPR 0',
  sub: 'First Term 2083',
  draftLabel: 'Keep as draft',
  issueLabel: 'Issue invoice',
  blocked: HINT,
  busy: false,
  onDraft: vi.fn(),
  onIssue: vi.fn(),
}

afterEach(() => {
  cleanup()
  h.phone = false
})

describe('BillDock', () => {
  it('on a phone pins only the total, the full hint and the actions; the due date and earlier balance sit above it', () => {
    h.phone = true
    render(<BillDock {...props} />)
    const dock = screen.getByTestId('bill-dock')
    expect(dock.className).toContain('sticky')
    expect(dock).toHaveTextContent('NPR 0')
    expect(dock.contains(screen.getByRole('button', { name: 'Keep as draft' }))).toBe(true)
    expect(dock.contains(screen.getByRole('button', { name: 'Issue invoice' }))).toBe(true)
    // The hint is shown whole, never cut to "Pick w…".
    const note = screen.getByTestId('bill-dock-note')
    expect(note).toHaveTextContent(HINT)
    expect(note.className).not.toContain('truncate')
    expect(note.className).not.toContain('whitespace-nowrap')
    // When it falls due and the earlier balance are in the page, not the pinned bar.
    const settings = screen.getByTestId('bill-dock-settings')
    expect(dock.contains(settings)).toBe(false)
    expect(dock.contains(screen.getByRole('radiogroup'))).toBe(false)
    expect(settings.className).not.toContain('sticky')
  })

  it('on a tablet or desktop keeps one bar with everything in it', () => {
    render(<BillDock {...props} />)
    const dock = screen.getByTestId('bill-dock')
    expect(dock.contains(screen.getByRole('radiogroup'))).toBe(true)
    expect(dock.contains(screen.getByRole('button', { name: 'Issue invoice' }))).toBe(true)
  })
})
