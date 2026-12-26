import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }))
vi.mock('@edforge/finance-services', () => ({ useRecordManualPayment: () => ({ mutateAsync: vi.fn() }) }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => String(n) }) }))
vi.mock('../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian' }) }))

import { HeldPaymentNotice } from '../components/shared/HeldPaymentNotice'
import { holdPayment } from '../lib/held-payment'

const hold = () => holdPayment('school-1', { dto: { gateway: 'cash', amount: 100 } as never, key: 'k1', from: 'counter', students: ['s1'] })

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.restoreAllMocks()
})

describe('the notice for a payment with no answer', () => {
  it('stays away while the form beside it is still sending that payment', () => {
    hold()
    render(<HeldPaymentNotice schoolId="school-1" students={[]} skip={new Set(['k1'])} />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('cannot send again with no connection, and says why', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    hold()
    render(<HeldPaymentNotice schoolId="school-1" students={[]} />)
    expect(screen.getByText('heldPayment.offline')).toBeInTheDocument()
    expect((screen.getByRole('button', { name: 'heldPayment.send' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
