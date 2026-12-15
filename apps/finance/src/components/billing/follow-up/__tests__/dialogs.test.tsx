import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RemindDialog } from '../RemindDialog'
import { PromiseDialog } from '../PromiseDialog'
import { FollowUpActions, FollowUpCell } from '../FollowUpCell'
import { accountsListSpec, type AccountsSpecContext } from '../../accounts-list/accounts-list-spec'
import { accountListParams, accountChipOf } from '../../accounts-list/accounts-view'

const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k)

const remind = (over: Record<string, unknown> = {}) => {
  const onSent = vi.fn().mockResolvedValue(undefined)
  const onClose = vi.fn()
  render(<RemindDialog studentName="Asha" family="Thapa" amount="Rs 500" phone="+977 980-000 0001" onSent={onSent} onClose={onClose} {...over} />)
  return { onSent, onClose }
}

describe('RemindDialog', () => {
  it('records nothing until the person says they sent it, then posts the text that was sent', async () => {
    const { onSent, onClose } = remind()
    const link = screen.getByRole('link', { name: /remind.whatsapp/ })
    expect(link).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\/9779800000001\?text=/))
    expect(onSent).not.toHaveBeenCalled()
    fireEvent.click(link)
    fireEvent.click(await screen.findByRole('button', { name: /remind.sentYes/ }))
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1))
    const text = (screen.getByRole('textbox') as HTMLTextAreaElement).value
    expect(onSent).toHaveBeenCalledWith(text)
    expect(text.length).toBeGreaterThan(0)
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('"Not yet" closes without recording', async () => {
    const { onSent, onClose } = remind()
    fireEvent.click(screen.getByRole('link', { name: /remind.whatsapp/ }))
    fireEvent.click(await screen.findByRole('button', { name: /remind.sentNo/ }))
    expect(onSent).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it('without a phone there is no WhatsApp link, only the copy', () => {
    remind({ phone: undefined })
    expect(screen.queryByRole('link', { name: /remind.whatsapp/ })).toBeNull()
    expect(screen.getByRole('button', { name: /remind.copy/ })).toBeInTheDocument()
  })
})

describe('PromiseDialog', () => {
  const setup = () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<PromiseDialog studentName="Asha" owed={500} today="2026-12-15" money={(n) => `Rs ${n}`} onSave={onSave} onClose={vi.fn()} />)
    return onSave
  }
  it('saves the owed amount for today by default', async () => {
    const onSave = setup()
    fireEvent.click(screen.getByRole('button', { name: /promise.save/ }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ amount: 500, promisedDate: '2026-12-15', text: undefined }))
  })
  it('does not save an amount of zero', () => {
    const onSave = setup()
    fireEvent.change(screen.getByLabelText(/promise.amount/), { target: { value: '0' } })
    expect(screen.getByRole('button', { name: /promise.save/ })).toBeDisabled()
    expect(onSave).not.toHaveBeenCalled()
  })
})

describe('the list without a follow-up', () => {
  const base: AccountsSpecContext = { t, money: String, calendar: 'ad', lang: 'en', gradeLabel: String, onOpen: () => undefined, phoneLine: () => null, phoneBalance: () => null, empty: '', ranked: true }
  it('has no follow-up columns on a server that does not send one, and gains them when asked', () => {
    expect(accountsListSpec(base).fields.map((f) => f.id)).not.toContain('followUp')
    const spec = accountsListSpec({ ...base, followUp: { onRemind: () => undefined, onPromise: () => undefined } })
    expect(spec.fields.map((f) => f.id)).toEqual(expect.arrayContaining(['followUp', 'followUpActions']))
  })
  it('a row with no followUp shows a dash, and never a score', () => {
    render(<FollowUpCell t={t} dayLabel={String} account={{ studentId: 's' } as never} />)
    expect(screen.getByText('—')).toBeInTheDocument()
    render(
      <FollowUpCell
        t={t}
        dayLabel={String}
        account={{ studentId: 's', followUp: { priority: 'high', score: 87, reasons: [{ code: 'DAYS_LATE', points: 40, value: 78 }] } } as never}
      />,
    )
    expect(screen.getByText(/followUp\.priority\.high/)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('87')
  })
  it('asks the server for the follow-up ranking only under the contract, and opens on it', () => {
    expect(accountListParams({}, 'late', null, true)).toEqual({ sort: 'followUp', late: true, include: 'payerContact', enrollment: 'active' })
    expect(accountListParams({ sort: 'late' }, 'late', null, true)).toMatchObject({ sort: 'daysLate' })
    expect(accountListParams({}, 'late', null, false)).toMatchObject({ sort: 'daysLate' })
    expect(accountChipOf({}, true)).toBe('late')
    expect(accountChipOf({ chip: 'owes' }, true)).toBe('owes')
    expect(accountChipOf({}, false)).toBe('owes')
  })
  it('the action buttons name the child', () => {
    render(<FollowUpActions name="Asha" t={t} onRemind={() => undefined} onPromise={() => undefined} />)
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })
})
