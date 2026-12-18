/**
 * F-5b: a payment taken offline waits on this device and goes out once, under
 * one idempotency key, when the connection comes back; a passing failure
 * resends the same body and key; a refusal is parked for the person, never
 * resent on its own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setStorageOwnerSource } from '@edforge/config/user-storage'
import { getWaitingSaves } from '@edforge/config/waiting-saves'
import { queuedSaves, resetSaveQueueForTests } from '@edforge/api-client/save-queue'

const recordManualPayment = vi.fn()
vi.mock('@edforge/finance-services', () => ({ recordManualPayment: (...args: unknown[]) => recordManualPayment(...args) }))

import { OFFLINE_PAYMENT_KIND, isQueueable, queuePayment, resetOfflinePaymentsForTests, type OfflinePayment } from '../offline-payments'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const PAYMENT: OfflinePayment = { schoolId: 'sch-1', dto: { invoiceId: 'inv-1', amount: 2000, gateway: 'cash', paidDate: '2026-12-18' } as OfflinePayment['dto'] }
const SUBJECT = { schoolId: 'sch-1', studentId: 'stu-1', amount: '2000', method: 'cash', takenAt: '2026-12-18T04:10:00.000Z' }

function setOnline(online: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { value: online, configurable: true })
  window.dispatchEvent(new Event(online ? 'online' : 'offline'))
}
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  recordManualPayment.mockReset()
  setStorageOwnerSource(() => ({ userId: 'u-accountant', tenantId: 't-scoggins' }))
  resetSaveQueueForTests()
  resetOfflinePaymentsForTests()
  setOnline(false)
})

afterEach(() => {
  resetOfflinePaymentsForTests()
  resetSaveQueueForTests()
  setStorageOwnerSource(() => null)
  setOnline(true)
  vi.useRealTimers()
})

describe('the offline counter (F-5b)', () => {
  it('takes only cash and cheques offline', () => {
    expect(isQueueable('cash')).toBe(true)
    expect(isQueueable('cheque')).toBe(true)
    expect(isQueueable('bank_transfer')).toBe(false)
    expect(isQueueable('esewa')).toBe(false)
  })

  it('keeps the payment on this device while offline and sends nothing', async () => {
    const id = queuePayment(PAYMENT, SUBJECT, 'Asha Karki')
    await settle()
    expect(recordManualPayment).not.toHaveBeenCalled()
    const save = getWaitingSaves().find((s) => s.id === id)
    expect(save).toMatchObject({ kind: OFFLINE_PAYMENT_KIND, status: 'waiting', label: 'Asha Karki', subject: SUBJECT })
  })

  it('sends it once when back online, with the queue key as the payment idempotency key', async () => {
    recordManualPayment.mockResolvedValue({ id: 'pay-1', receiptNumber: 'RCP-1', amount: 2000 })
    queuePayment(PAYMENT, SUBJECT, 'Asha Karki')
    const key = queuedSaves()[0]!.mutationId
    setOnline(true)
    await settle()
    expect(recordManualPayment).toHaveBeenCalledTimes(1)
    expect(recordManualPayment).toHaveBeenCalledWith('sch-1', { ...PAYMENT.dto, idempotencyKey: key })
    expect(key).toMatch(UUID)
    expect(queuedSaves()).toHaveLength(0)
  })

  it('a dropped connection sends the same body under the same key again', async () => {
    recordManualPayment.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValue({ id: 'pay-1', amount: 2000 })
    queuePayment(PAYMENT, SUBJECT, 'Asha Karki')
    setOnline(true)
    await settle()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(recordManualPayment).toHaveBeenCalledTimes(2)
    const [first, second] = recordManualPayment.mock.calls
    expect(second).toEqual(first)
    expect(queuedSaves()).toHaveLength(0)
  })

  it('a refusal is parked with its code for the person, and not sent again on its own', async () => {
    recordManualPayment.mockRejectedValue({ response: { status: 409, data: { statusCode: 409, code: 'INVOICE_NOT_PAYABLE', message: 'server words' } } })
    queuePayment(PAYMENT, SUBJECT, 'Asha Karki')
    setOnline(true)
    await settle()
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(recordManualPayment).toHaveBeenCalledTimes(1)
    expect(getWaitingSaves()[0]).toMatchObject({ status: 'parked', reason: { status: 409, code: 'INVOICE_NOT_PAYABLE' } })
  })

  it('two payments taken offline each go once, each with its own key', async () => {
    recordManualPayment.mockResolvedValue({ id: 'pay', amount: 1 })
    queuePayment(PAYMENT, SUBJECT, 'Asha Karki')
    queuePayment({ ...PAYMENT, dto: { ...PAYMENT.dto, invoiceId: 'inv-2', amount: 500 } }, { ...SUBJECT, amount: '500' }, 'Asha Karki')
    setOnline(true)
    await settle()
    await settle()
    expect(recordManualPayment).toHaveBeenCalledTimes(2)
    const keys = recordManualPayment.mock.calls.map((c) => (c[1] as { idempotencyKey: string }).idempotencyKey)
    expect(new Set(keys).size).toBe(2)
  })
})
