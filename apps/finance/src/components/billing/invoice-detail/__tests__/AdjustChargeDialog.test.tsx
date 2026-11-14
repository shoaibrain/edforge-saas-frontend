/**
 * FIN-5.9: Adjust charge posts amount + reason with an idempotency key bound
 * to the request, and explains the server's refusals.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import type { CreateChargeAdjustmentDto } from '@edforge/types'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.amount ? `${k}:${o.amount}` : k),
  }),
}))
vi.mock('framer-motion', () => ({
  motion: { div: ({ children, initial: _i, animate: _a, exit: _e, ...rest }: Record<string, unknown>) => <div {...rest}>{children as React.ReactNode}</div> },
}))

import { AdjustChargeDialog } from '../AdjustChargeDialog'
import { chargeAdjustmentsEnabled, resetChargeAdjustmentsForTests } from '../../../../lib/charge-adjustments'

const amountField = () => document.getElementById('adjust-amount') as HTMLInputElement
const reasonField = () => document.getElementById('adjust-reason') as HTMLTextAreaElement
const submit = () => screen.getByRole('button', { name: /adjustCharge\.submit/ }) as HTMLButtonElement

let keyRef: { current: { signature: string; key: string } | null } = { current: null }

function renderDialog(onConfirm = vi.fn(async (_d: CreateChargeAdjustmentDto) => {})) {
  render(
    <AdjustChargeDialog
      invoice={{ id: 'inv-1', invoiceNumber: 'INV-1', amountDue: 1000 }}
      format={(n) => `Rs ${n}`}
      isPending={false}
      onConfirm={onConfirm}
      onClose={vi.fn()}
      keyRef={keyRef}
    />,
  )
  return onConfirm
}

const fill = (amount: string, reason = 'Sibling discount') => {
  fireEvent.change(amountField(), { target: { value: amount } })
  fireEvent.change(reasonField(), { target: { value: reason } })
}

beforeEach(() => {
  keyRef = { current: null }
  vi.stubEnv('PUBLIC_FINANCE_CHARGE_ADJUSTMENTS', 'true')
  resetChargeAdjustmentsForTests()
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('AdjustChargeDialog (FIN-5.9)', () => {
  it('blocks until an amount within what is due and a reason are given', () => {
    renderDialog()
    expect(submit().disabled).toBe(true)
    expect(screen.getByText('adjustCharge.blocked.amount')).toBeTruthy()
    fill('1200')
    expect(submit().disabled).toBe(true)
    expect(screen.getByText('adjustCharge.blocked.exceeds:Rs 1000')).toBeTruthy()
    fill('300', '   ')
    expect(screen.getByText('adjustCharge.blocked.reason')).toBeTruthy()
  })

  it('posts amount, trimmed reason and a key; a lost answer is retried with the same key', async () => {
    const onConfirm = vi.fn(async (_d: CreateChargeAdjustmentDto) => {
      throw { response: { status: 504 } }
    })
    renderDialog(onConfirm)
    fill('300', '  Sibling discount ')
    await act(async () => fireEvent.click(submit()))
    await act(async () => fireEvent.click(submit()))
    const [first, retry] = onConfirm.mock.calls.map((c) => c[0])
    expect(first).toMatchObject({ amount: 300, reason: 'Sibling discount' })
    expect(first.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    expect(retry.idempotencyKey).toBe(first.idempotencyKey)
  })

  it('a lost answer, then close and reopen, resends under the same key (the page holds it)', async () => {
    const onConfirm = vi.fn(async (_d: CreateChargeAdjustmentDto) => {
      throw { response: { status: 504 } }
    })
    renderDialog(onConfirm)
    fill('300')
    await act(async () => fireEvent.click(submit()))
    cleanup()
    renderDialog(onConfirm)
    fill('300')
    await act(async () => fireEvent.click(submit()))
    expect(onConfirm.mock.calls[1][0].idempotencyKey).toBe(onConfirm.mock.calls[0][0].idempotencyKey)
  })

  it('an answered refusal drops the key, and explains with the server figure', async () => {
    const onConfirm = vi.fn(async (_d: CreateChargeAdjustmentDto) => {
      throw { response: { status: 400, data: { code: 'ADJUSTMENT_EXCEEDS_AMOUNT_DUE', params: { amountDue: 800 } } } }
    })
    renderDialog(onConfirm)
    fill('900')
    await act(async () => fireEvent.click(submit()))
    expect(screen.getByRole('alert').textContent).toBe('adjustCharge.refused.exceeds:Rs 800')
    await act(async () => fireEvent.click(submit()))
    expect(onConfirm.mock.calls[1][0].idempotencyKey).not.toBe(onConfirm.mock.calls[0][0].idempotencyKey)
  })

  it.each([
    [400, 'INVOICE_NOT_ADJUSTABLE', 'adjustCharge.refused.notAdjustable'],
    [403, 'APPROVER_REQUIRED', 'adjustCharge.refused.approverRequired'],
    [409, 'IDEMPOTENCY_KEY_REUSED', 'adjustCharge.refused.keyReused'],
    [409, 'CONCURRENT_UPDATE', 'adjustCharge.refused.concurrent'],
  ])('%s %s is explained', async (status, code, key) => {
    renderDialog(vi.fn(async () => {
      throw { response: { status, data: { code } } }
    }))
    fill('300')
    await act(async () => fireEvent.click(submit()))
    expect(screen.getByRole('alert').textContent).toMatch(new RegExp(`^${key}`))
  })

  it('404 CHARGE_ADJUSTMENTS_DISABLED explains and withdraws the action', async () => {
    renderDialog(vi.fn(async () => {
      throw { response: { status: 404, data: { code: 'CHARGE_ADJUSTMENTS_DISABLED' } } }
    }))
    fill('300')
    expect(chargeAdjustmentsEnabled()).toBe(true)
    await act(async () => fireEvent.click(submit()))
    expect(screen.getByRole('alert').textContent).toMatch(/^adjustCharge\.refused\.disabled/)
    expect(chargeAdjustmentsEnabled()).toBe(false)
  })
})
