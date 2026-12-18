/**
 * Bill students' dock (#976 QA P1-3, F-8): a glass bar pinned at the foot with
 * the total, why it can't issue yet (in full) and the two actions. When it
 * falls due and the earlier balance sit in step 2 (For), never in the bar.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const h = vi.hoisted(() => ({ phone: false }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => h.phone }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.month ? `${k} ${String(o.month)}` : k), i18n: { language: 'en' } }),
}))

import { BillDock, BillDue, type BillDockProps } from '../BillDock'

const HINT = 'Pick who to bill, then the fees to bill them for, before issuing.'
const props: BillDockProps = {
  total: 'NPR 0',
  sub: 'First Term 2083',
  draftLabel: 'Keep as draft',
  issueLabel: 'Issue invoice',
  blocked: HINT,
  busy: null,
  onDraft: vi.fn(),
  onIssue: vi.fn(),
}

afterEach(() => {
  cleanup()
  h.phone = false
})

describe('BillDock', () => {
  it.each([true, false])('pins only the total, the full hint and the actions on glass (phone %s)', (phone) => {
    h.phone = phone
    render(<BillDock {...props} />)
    const dock = screen.getByTestId('bill-dock')
    expect(dock.className).toContain('sticky')
    expect(dock.className).toContain('ef-glass')
    expect(dock).toHaveTextContent('NPR 0')
    expect(dock.contains(screen.getByRole('button', { name: 'Keep as draft' }))).toBe(true)
    expect(dock.contains(screen.getByRole('button', { name: 'Issue invoice' }))).toBe(true)
    // The hint is shown whole, never cut to "Pick w…".
    const note = screen.getByTestId('bill-dock-note')
    expect(note).toHaveTextContent(HINT)
    expect(note.className).not.toContain('truncate')
    expect(screen.queryByRole('radiogroup')).toBeNull()
  })

  it.each([true, false])('says what the run is doing and holds the actions while it runs (phone %s)', (phone) => {
    h.phone = phone
    render(<BillDock {...props} busy="Issuing 4 invoices · 2 of 4 done" />)
    expect(screen.getByRole('status')).toHaveTextContent('Issuing 4 invoices · 2 of 4 done')
    expect(screen.getByRole('status')).not.toHaveTextContent(HINT)
    expect(screen.getByRole('button', { name: 'Keep as draft' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Issue invoice' })).toBeDisabled()
  })
})

describe('BillDue', () => {
  it('picks when it falls due and whether the earlier balance shows', () => {
    const onPreset = vi.fn()
    render(<BillDue dates={{ in15: '15 Poush 2083', in30: '30 Poush 2083', monthEnd: '29 Poush 2083' }} dueAd="30 Dec" preset="in15" onPreset={onPreset} monthName="Poush" showEarlier={false} onShowEarlier={vi.fn()} />)
    expect(screen.getByText('15 Poush 2083')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^bill.dock.dueDate/ }))
    fireEvent.click(screen.getByRole('option', { name: /bill.dock.monthEnd Poush/ }))
    expect(onPreset).toHaveBeenCalledWith('monthEnd')
  })
})
