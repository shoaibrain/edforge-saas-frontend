import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key.split('.').pop() }) }))

const { CloseDrawerDialog } = await import('../CloseDrawerDialog')

const closed = { schoolId: 's', day: '2026-12-14', cashierId: 'c', expectedCash: 1500, countedCash: 1400, difference: -100, paymentCount: 3, closedAt: 'x' }
const base = { dayLabel: 'today', inDrawer: 1500, money: (n: number) => `Rs ${n}`, isPending: false, onClose: vi.fn() }

describe('CloseDrawerDialog', () => {
  it('sends the counted cash and note, then shows the server\'s expected figure and the shortfall', async () => {
    const onSubmit = vi.fn().mockResolvedValue(closed)
    render(<CloseDrawerDialog {...base} onSubmit={onSubmit} />)
    const [counted] = screen.getAllByRole('textbox')
    fireEvent.change(counted!, { target: { value: '1400' } })
    fireEvent.click(screen.getByRole('button', { name: 'confirm' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(1400, undefined))
    expect(await screen.findByText('Rs 1500')).toBeTruthy()
    expect(screen.getByText('short')).toBeTruthy()
    expect(screen.getByText('Rs 100')).toBeTruthy()
  })

  it('cannot close with nothing counted, and shows a refusal', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('x'))
    render(<CloseDrawerDialog {...base} onSubmit={onSubmit} />)
    const confirm = screen.getByRole('button', { name: 'confirm' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.change(screen.getAllByRole('textbox')[0]!, { target: { value: '0' } })
    fireEvent.click(confirm)
    expect((await screen.findByRole('alert')).textContent).toBeTruthy()
  })
})
