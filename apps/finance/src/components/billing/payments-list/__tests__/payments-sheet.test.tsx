import { describe, expect, it, vi } from 'vitest'
import { sheetProblems } from '@edforge/ui'
import { paymentsSheet, type PaymentsSheetOptions, type RowsShown } from '../payments-sheet'

const options = (o: Partial<PaymentsSheetOptions> = {}): PaymentsSheetOptions => ({
  t: (key) => key,
  accountant: false,
  rows: 'received',
  month: 'February',
  all: false,
  unsent: false,
  methods: [{ value: 'cash', label: 'Cash' }],
  takers: [],
  nameOf: () => 'Amelia Adams',
  gradeOf: () => undefined,
  money: (n) => `$${n}`,
  figure: String,
  methodOf: (p) => p.gateway,
  whenOf: () => '10:20 AM',
  dayOf: () => 'Feb 9',
  staffName: () => 'Kevin Doyle',
  onPrint: vi.fn(),
  busy: false,
  online: true,
  ...o,
})
const presets = (o: Partial<PaymentsSheetOptions>) => paymentsSheet(options(o)).presets!.choices.map((c) => c.value)

describe('the payments sheet', () => {
  it.each<RowsShown>(['received', 'reversed', 'waiting'])('is a sheet the shared table accepts: %s', (rows) => {
    for (const accountant of [true, false]) expect(sheetProblems(paymentsSheet(options({ rows, accountant, waits: 'yours', unsent: true })))).toEqual([])
  })

  it('opens the accountant on their own payments and everyone else on refunds and voids', () => {
    expect(paymentsSheet(options({ accountant: true })).presets!.all).toBe('paymentsPage.preset.mine')
    expect(presets({ accountant: true, waits: 'theirs', unsent: true })).toEqual(['today', 'month', 'reversed', 'waiting', 'unsent'])
    expect(paymentsSheet(options()).presets!.all).toBe('paymentsPage.preset.reversed')
    expect(presets({ waits: 'yours' })).toEqual(['waiting', 'today', 'month'])
  })

  it('offers every payment only to a link that asked for it', () => {
    expect(presets({ all: true })).toEqual(['today', 'month', 'all'])
    expect(presets({ accountant: true, all: true })).toEqual(['today', 'month', 'reversed', 'all'])
  })

  it('offers what waits only where the server holds requests', () => {
    expect(presets({})).toEqual(['today', 'month'])
  })

  it('asks who took it only of someone who checks other people’s payments', () => {
    expect(paymentsSheet(options()).filters!.map((f) => f.key)).toEqual(['method', 'by'])
    expect(paymentsSheet(options({ accountant: true })).filters!.map((f) => f.key)).toEqual(['method'])
  })
})
