/**
 * F-5b on screen: Taken offline says the payment waits on this device, shows
 * the whole amount, prints the slip on this device (no Share, which needs the
 * server's PDF), and the slip says the number comes when sent. The counter's
 * "Waiting to send · N" lists what is still on the device, and a refused one
 * says why in words with Send again and Discard.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { WaitingSave } from '@edforge/config/waiting-saves'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (key: string, o?: Record<string, unknown>) => [key, ...['amount', 'n', 'method', 'time'].filter((f) => o && f in o).map((f) => String(o![f]))].join(' '),
    i18n: { language: 'en' },
  }),
}))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children }: { children: unknown }) => children }))
const saves: WaitingSave[] = []
vi.mock('@edforge/config/waiting-saves', () => ({
  useWaitingSaves: () => saves,
  useWaitingSave: (id: string) => saves.find((s) => s.id === id),
}))
const retrySave = vi.fn()
const discardSave = vi.fn()
vi.mock('@edforge/api-client/save-queue', () => ({ retrySave: (id: string) => retrySave(id), discardSave: (id: string) => discardSave(id), enqueueSave: vi.fn(), registerSaveHandler: vi.fn() }))
vi.mock('@edforge/finance-services', () => ({ recordManualPayment: vi.fn() }))

import { CounterDone } from '../CounterDone'
import { ReceiptPaper } from '../ReceiptSide'
import { WaitingPayments } from '../WaitingPayments'
import { PrintSlip } from '../PrintSlip'

const money = (n: number) => `Rs ${n}`
afterEach(() => {
  cleanup()
  saves.length = 0
})

describe('Taken offline (F-5b)', () => {
  const done = (onPrintSlip = vi.fn(), onShare = vi.fn()) =>
    render(
      <CounterDone
        result={{ recorded: [], queued: { ids: ['save-1'], amount: 2000 } }}
        from="Ram Karki"
        method="Cash"
        student={{ studentId: 'stu-1', name: 'Asha Karki' }}
        left={0}
        money={money}
        onPrint={vi.fn()}
        onShare={onShare}
        onNext={vi.fn()}
        onAccount={vi.fn()}
        onPrintSlip={onPrintSlip}
      />,
    )

  it('says it is queued, shows the whole amount, and prints the slip on this device without Share', () => {
    saves.push({ id: 'save-1', source: 'save-queue', kind: 'Payment', status: 'waiting' })
    const onPrintSlip = vi.fn()
    done(onPrintSlip)
    expect(screen.getByText('Rs 2000')).toBeTruthy()
    expect(screen.getByText('takePayment.counter.done.queued')).toBeTruthy()
    expect(screen.queryByText('takePayment.counter.done.share')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'takePayment.counter.done.print' }))
    expect(onPrintSlip).toHaveBeenCalledTimes(1)
  })

  it('the slip has no receipt number until the payment is sent', () => {
    render(<ReceiptPaper queued dateLabel="18 Dec" student="Asha Karki" lines={[]} total={2000} words="" method="Cash" balance={0} money={money} />)
    expect(screen.getByText('takePayment.counter.paper.numberWhenSent')).toBeTruthy()
  })

  it('prints once, then lets the page go back', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => window.dispatchEvent(new Event('afterprint')))
    const onDone = vi.fn()
    const { rerender } = render(<PrintSlip slip={{ dateLabel: '18 Dec', student: 'Asha Karki', lines: [], total: 2000, words: '', method: 'Cash', balance: 0, money, queued: true }} onDone={onDone} />)
    rerender(<PrintSlip slip={{ dateLabel: '18 Dec', student: 'Asha Karki', lines: [], total: 2000, words: '', method: 'Cash', balance: 0, money, queued: true }} onDone={onDone} />)
    expect(print).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-print-slip]')).toBeTruthy()
    print.mockRestore()
  })
})

describe('Waiting to send (F-5b)', () => {
  const subject = { schoolId: 'sch-1', studentId: 'stu-1', amount: '2000', method: 'cash', takenAt: '2026-12-18T04:10:00.000Z' }

  it('lists this school’s payments still on the device, and nothing for another school or one already sent', () => {
    saves.push(
      { id: 's-1', source: 'save-queue', kind: 'Payment', status: 'waiting', label: 'Asha Karki', subject },
      { id: 's-2', source: 'save-queue', kind: 'Payment', status: 'waiting', label: 'Other', subject: { ...subject, schoolId: 'sch-2' } },
      { id: 's-3', source: 'save-queue', kind: 'Payment', status: 'sent', label: 'Gone', subject },
      { id: 's-4', source: 'save-queue', kind: 'StudentSectionAttendanceEvent', status: 'waiting', label: 'Grade 6 A', subject: { schoolId: 'sch-1' } },
    )
    render(<WaitingPayments schoolId="sch-1" money={money} time={() => '9:52 AM'} />)
    const list = screen.getByRole('region', { name: 'takePayment.counter.waiting 1' })
    expect(within(list).getByText('Asha Karki')).toBeTruthy()
    expect(within(list).getByText('takePayment.counter.waitingRow paymentsMonth.methods.cash 9:52 AM')).toBeTruthy()
    expect(within(list).getByText('Rs 2000')).toBeTruthy()
    expect(screen.queryByText('Other')).toBeNull()
    expect(screen.queryByText('Gone')).toBeNull()
    expect(screen.queryByText('Grade 6 A')).toBeNull()
  })

  it('a refused payment offers Send again and Discard', () => {
    saves.push({ id: 's-1', source: 'save-queue', kind: 'Payment', status: 'parked', label: 'Asha Karki', subject, reason: { status: 409, code: 'INVOICE_NOT_PAYABLE' } })
    render(<WaitingPayments schoolId="sch-1" money={money} time={() => '9:52 AM'} />)
    fireEvent.click(screen.getByRole('button', { name: /Send again/ }))
    fireEvent.click(screen.getByRole('button', { name: /Discard/ }))
    expect(retrySave).toHaveBeenCalledWith('s-1')
    expect(discardSave).toHaveBeenCalledWith('s-1')
  })

  it('shows nothing when no payment waits', () => {
    const { container } = render(<WaitingPayments schoolId="sch-1" money={money} time={() => ''} />)
    expect(container.innerHTML).toBe('')
  })
})
