import { describe, expect, it } from 'vitest'
import {
  counterSums,
  extraChoicesFor,
  offeredBills,
  counterEvent,
  readAmount,
  type CounterBill,
  type CounterInput,
} from '../counter'

const base: CounterInput = { ticked: 4500, amountText: null, method: 'cash', givenText: null, placed: null }

describe('readAmount', () => {
  it('reads dollars and cents, with or without the sign and commas', () => {
    expect(readAmount('4,500')).toBe(4500)
    expect(readAmount('$4,500.50')).toBe(4500.5)
    expect(readAmount(' 350 ')).toBe(350)
  })

  it('anything else is not an amount', () => {
    expect(readAmount('four thousand')).toBeNull()
    expect(readAmount('4500.505')).toBeNull()
    expect(readAmount('')).toBeNull()
    expect(readAmount('-20')).toBeNull()
  })
})

describe('offeredBills', () => {
  const bills: CounterBill[] = [
    { id: 'INV-3', owed: 4500, dueDate: '2027-01-30', studentId: 'ethan', payerId: 'sarah' },
    { id: 'INV-1', owed: 2850, dueDate: '2026-12-30', studentId: 'ethan', payerId: 'sarah' },
    { id: 'INV-9', owed: 350, dueDate: '2027-02-26', studentId: 'anna', payerId: 'sarah' },
    { id: 'INV-7', owed: 900, dueDate: '2027-01-30', studentId: 'liam', payerId: 'other-parent' },
    { id: 'INV-2', owed: 0, dueDate: '2026-11-30', studentId: 'ethan', payerId: 'sarah' },
  ]

  it("ticks the student's own bills, oldest first, and leaves paid bills out", () => {
    const out = offeredBills(bills, 'ethan')
    expect(out.filter((o) => !o.sibling).map((o) => [o.bill.id, o.ticked])).toEqual([
      ['INV-1', true],
      ['INV-3', true],
    ])
  })

  it("offers a sister's bill only when the same parent pays, and never ticks it", () => {
    const out = offeredBills(bills, 'ethan')
    expect(out.filter((o) => o.sibling).map((o) => [o.bill.id, o.ticked])).toEqual([['INV-9', false]])
  })

  it("never offers another family's bill", () => {
    expect(offeredBills(bills, 'ethan').some((o) => o.bill.id === 'INV-7')).toBe(false)
  })
})

describe('counterSums: the typed amount is never changed', () => {
  it('fills itself with the ticked total while untouched', () => {
    const s = counterSums(base)
    expect(s.received).toBe(4500)
    expect(s.hold).toBeNull()
    expect(s.taken).toBe(4500)
  })

  it('ticking or unticking bills does not move a typed amount', () => {
    for (const ticked of [0, 350, 4500, 4850, 12000]) {
      expect(counterSums({ ...base, ticked, amountText: '4,000' }).received).toBe(4000)
    }
  })

  it('switching the way of paying does not move a typed amount', () => {
    for (const method of ['cash', 'check', 'card', 'apple-pay', 'bank-transfer'] as const) {
      expect(counterSums({ ...base, method, amountText: '4,000.37' }).received).toBe(4000.37)
    }
  })

  it('less than the ticked bills is a part payment that says what stays owed', () => {
    const s = counterSums({ ...base, amountText: '4,000' })
    expect(s.left).toBe(500)
    expect(s.extra).toBe(0)
    expect(s.hold).toBeNull()
    expect(s.taken).toBe(4000)
  })

  it('text that is not an amount stays, and keeps Take off', () => {
    const s = counterSums({ ...base, amountText: 'four thousand' })
    expect(s.hold).toBe('enter-amount')
    expect(s.received).toBe(0)
  })

  it('nothing ticked and nothing typed keeps Take off', () => {
    expect(counterSums({ ...base, ticked: 0 }).hold).toBe('enter-amount')
  })
})

describe('counterSums: money over the bills', () => {
  const over: CounterInput = { ...base, method: 'card', amountText: '6,000' }

  it('is named, and Take stays off until it is placed', () => {
    const s = counterSums(over)
    expect(s.extra).toBe(1500)
    expect(s.hold).toBe('place-extra')
    expect(s.extraLine).toEqual({ amount: 1500, placed: null })
  })

  it('as credit: the receipt shows the full amount with the credit on its own line', () => {
    const s = counterSums({ ...over, placed: 'credit' })
    expect(s.hold).toBeNull()
    expect(s.taken).toBe(6000)
    expect(s.extraLine).toEqual({ amount: 1500, placed: 'credit' })
    expect(4500 + (s.extraLine?.amount ?? 0)).toBe(s.taken)
  })

  it('as change for cash: the typed amount stays, the receipt is for the bills, the extra goes back', () => {
    const s = counterSums({ ...base, amountText: '6,000', placed: 'change' })
    expect(s.received).toBe(6000)
    expect(s.taken).toBe(4500)
    expect(s.giveBack).toBe(1500)
    expect(s.extraLine).toBeNull()
    expect(s.drawerCash).toBe(4500)
  })

  it('as a refund request: the extra waits on its own line and the full amount is taken', () => {
    const s = counterSums({ ...over, placed: 'ask-refund' })
    expect(s.taken).toBe(6000)
    expect(s.extraLine).toEqual({ amount: 1500, placed: 'ask-refund' })
  })

  it('a choice made for the extra is dropped once there is no extra', () => {
    const s = counterSums({ ...base, amountText: '4,500', placed: 'credit' })
    expect(s.extraLine).toBeNull()
    expect(s.hold).toBeNull()
  })

  const placed: CounterInput = { ...over, placed: 'credit' }

  it('ticking or unticking a bill asks again where the extra goes', () => {
    const next = counterEvent(placed, { kind: 'bills', ticked: 4850 })
    expect(next.placed).toBeNull()
    expect(next.amountText).toBe('6,000')
    expect(counterSums(next).hold).toBe('place-extra')
  })

  it('editing the amount asks again, and clears cash given on the phone only', () => {
    const cash: CounterInput = { ...base, amountText: '6,000', givenText: '6,000', placed: 'change' }
    expect(counterEvent(cash, { kind: 'amount', text: '7,000', phone: false })).toMatchObject({ amountText: '7,000', placed: null, givenText: '6,000' })
    expect(counterEvent(cash, { kind: 'amount', text: '7,000', phone: true })).toMatchObject({ placed: null, givenText: null })
  })

  it('a new way of paying keeps credit and asks again for change or refund', () => {
    expect(counterEvent(placed, { kind: 'method', method: 'cash' }).placed).toBe('credit')
    expect(counterEvent({ ...placed, placed: 'change' }, { kind: 'method', method: 'card' }).placed).toBeNull()
    expect(counterEvent({ ...placed, placed: 'refund' }, { kind: 'method', method: 'cash' }).placed).toBeNull()
  })

  it('no event rewrites a typed amount', () => {
    const events = [
      { kind: 'bills', ticked: 0 },
      { kind: 'method', method: 'check' },
      { kind: 'given', text: '9,000' },
      { kind: 'place', placed: 'credit' },
    ] as const
    for (const e of events) expect(counterEvent(placed, e).amountText).toBe('6,000')
  })
})

describe('counterSums: cash given', () => {
  it('says what to give back when more cash is handed over', () => {
    const s = counterSums({ ...base, givenText: '5,000' })
    expect(s.giveBack).toBe(500)
    expect(s.taken).toBe(4500)
    expect(s.hold).toBeNull()
  })

  it('cash given below the amount received keeps Take off', () => {
    const s = counterSums({ ...base, givenText: '4,000' })
    expect(s.cashShort).toBe(500)
    expect(s.hold).toBe('cash-short')
  })

  it('cash given that is not an amount keeps Take off', () => {
    expect(counterSums({ ...base, givenText: 'lots' }).hold).toBe('enter-cash-given')
  })

  it('cash given is ignored once there is money over the bills: no dead end', () => {
    const s = counterSums({ ...base, givenText: '5,000', amountText: '6,000', placed: 'credit' })
    expect(s.hold).toBeNull()
    expect(s.cashShort).toBe(0)
    expect(s.taken).toBe(6000)
    expect(counterSums({ ...base, givenText: 'lots', amountText: '6,000', placed: 'change' }).hold).toBeNull()
  })

  it('cash given is ignored for other ways of paying', () => {
    expect(counterSums({ ...base, method: 'check', givenText: '10' }).hold).toBeNull()
  })
})

describe('the drawer', () => {
  it('counts cash only', () => {
    expect(counterSums(base).drawerCash).toBe(4500)
    for (const method of ['check', 'card', 'apple-pay', 'bank-transfer'] as const) {
      expect(counterSums({ ...base, method }).drawerCash).toBe(0)
    }
  })

  it('previews what Take would add, as the frame does, even while Take is off', () => {
    expect(counterSums({ ...base, amountText: '6,000' }).drawerCash).toBe(6000)
    expect(counterSums({ ...base, amountText: '6,000', placed: 'change' }).drawerCash).toBe(4500)
  })
})

describe('extraChoicesFor', () => {
  it('offers change for cash only when there are bills to pay', () => {
    expect(extraChoicesFor(['accountant'], 'cash', 4500)).toEqual(['credit', 'change'])
    expect(extraChoicesFor(['accountant'], 'cash', 0)).toEqual(['credit'])
  })

  it('follows the money rule for a refund', () => {
    expect(extraChoicesFor(['accountant'], 'card', 4500, true)).toEqual(['credit', 'ask-refund'])
    expect(extraChoicesFor(['principal'], 'card', 4500, true)).toEqual(['credit', 'refund'])
    expect(extraChoicesFor(['vice-principal'], 'card', 4500, true)).toEqual([])
  })

  it('offers no ask for a refund until the server holds requests', () => {
    expect(extraChoicesFor(['accountant'], 'card', 4500)).toEqual(['credit'])
    expect(extraChoicesFor(['principal'], 'card', 4500)).toEqual(['credit', 'refund'])
  })
})
