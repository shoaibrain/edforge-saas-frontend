import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RemindDialog } from '../RemindDialog'
import { PromiseDialog } from '../PromiseDialog'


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
