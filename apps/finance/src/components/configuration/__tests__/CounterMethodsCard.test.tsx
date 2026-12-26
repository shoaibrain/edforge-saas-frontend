import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CounterMethodsCard } from '../CounterMethodsCard'

const h = vi.hoisted(() => ({ data: undefined as unknown, save: vi.fn() }))
vi.mock('@edforge/finance-services', () => ({ useCounterMethods: () => ({ data: h.data, refetch: vi.fn() }), useSaveCounterMethods: () => ({ mutateAsync: h.save, isPending: false }) }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k.split('.').pop() }) }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

afterEach(cleanup)

const methods = { cash: true, cheque: true, bank_transfer: false }

describe('ways to pay at the counter', () => {
  it('shows nothing where the server does not keep the choice', () => {
    h.data = { switchOn: false, methods }
    const { container } = render(<CounterMethodsCard schoolId="s" />)
    expect(container.textContent).toBe('')
  })

  it('saves the change with the version that was read', () => {
    h.data = { switchOn: true, methods, version: 3 }
    render(<CounterMethodsCard schoolId="s" />)
    fireEvent.click(screen.getByRole('switch', { name: 'cheque' }))
    expect(h.save).toHaveBeenCalledWith({ methods: { ...methods, cheque: false }, version: 3 })
  })

  it('keeps the last method on', () => {
    h.data = { switchOn: true, methods: { cash: true, cheque: false, bank_transfer: false } }
    render(<CounterMethodsCard schoolId="s" />)
    expect((screen.getByRole('switch', { name: 'cash' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
