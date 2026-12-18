import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ set: vi.fn(), handlers: new Map<string, { send: (p: unknown, id: string) => Promise<unknown> }>(), enqueue: vi.fn(() => 'save-1') }))

vi.mock('@edforge/finance-services', () => ({ setChequeClearance: h.set }))
vi.mock('@edforge/api-client/save-queue', () => ({
  registerSaveHandler: (kind: string, handler: { send: (p: unknown, id: string) => Promise<unknown> }) => {
    h.handlers.set(kind, handler)
    return () => h.handlers.delete(kind)
  },
  enqueueSave: h.enqueue,
}))

import { CHEQUE_CLEARANCE_KIND, queueClearance, registerChequeClearances, resetChequeClearancesForTests, sendClearance } from '../cheque-clearance-queue'

const refusal = (status: number, code?: string) => Object.assign(new Error('refused'), { response: { status, data: { code, message: 'server words' } } })

beforeEach(() => {
  h.set.mockReset()
  h.enqueue.mockClear()
  resetChequeClearancesForTests()
})
afterEach(() => resetChequeClearancesForTests())

describe('cheque clearances in the save queue', () => {
  it('sends a clearance as cleared, never bounced', async () => {
    h.set.mockResolvedValue({ id: 'p1', clearance: 'cleared' })
    await expect(sendClearance({ schoolId: 's1', paymentId: 'p1' })).resolves.toMatchObject({ clearance: 'cleared' })
    expect(h.set).toHaveBeenCalledWith('s1', 'p1', { outcome: 'cleared' })
  })

  it('treats an already-settled cheque as done, and passes any other refusal to the queue', async () => {
    h.set.mockRejectedValueOnce(refusal(409, 'CHEQUE_ALREADY_SETTLED'))
    await expect(sendClearance({ schoolId: 's1', paymentId: 'p1' })).resolves.toBeNull()
    h.set.mockRejectedValueOnce(refusal(403))
    await expect(sendClearance({ schoolId: 's1', paymentId: 'p1' })).rejects.toThrow('refused')
  })

  it('registers once and queues with the cheque as its subject', async () => {
    registerChequeClearances()
    registerChequeClearances()
    expect(h.handlers.has(CHEQUE_CLEARANCE_KIND)).toBe(true)
    expect(queueClearance({ schoolId: 's1', paymentId: 'p1' }, 'Aarav Sharma · R-1')).toBe('save-1')
    expect(h.enqueue).toHaveBeenCalledWith({ kind: 'PaymentClearance', payload: { schoolId: 's1', paymentId: 'p1' }, subject: { schoolId: 's1', paymentId: 'p1' }, label: 'Aarav Sharma · R-1' })
    h.set.mockResolvedValue({ id: 'p1' })
    await h.handlers.get(CHEQUE_CLEARANCE_KIND)!.send({ schoolId: 's1', paymentId: 'p1' }, 'm1')
    expect(h.set).toHaveBeenCalledTimes(1)
  })
})
