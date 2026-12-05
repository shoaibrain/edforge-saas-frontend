import { describe, it, expect } from 'vitest'
import { yearMonths, monthKey } from '../calendar'
import {
  billedFor,
  copyVerdicts,
  defaultPick,
  draftFor,
  dueDateOf,
  labelsOf,
  monthLastDay,
  monthState,
  periodsOf,
  repeatedFees,
  resolveWho,
  termMonths,
  termState,
  type WhoToken,
} from '../bill'

const aashik: WhoToken = { kind: 'student', studentId: 'a', name: 'Aashik', grade: '9' }
const roster = [
  { studentId: 'a', name: 'Aashik', grade: '9' },
  { studentId: 'b', name: 'Bikash', grade: '9' },
  { studentId: 'c', name: 'Chitra', grade: '10' },
]

describe('resolveWho', () => {
  it('one student is the one-child page', () => {
    const who = resolveWho([aashik], new Map(), undefined)
    expect(who.one?.studentId).toBe('a')
    expect(who.target).toEqual({ kind: 'students', studentIds: ['a'] })
  })

  it('grades alone bill whole grades by the server count', () => {
    const who = resolveWho([{ kind: 'grade', grade: '9', count: 15 }, { kind: 'grade', grade: '10', count: 16 }], new Map(), undefined)
    expect(who.one).toBeNull()
    expect(who.count).toBe(31)
    expect(who.target).toEqual({ kind: 'grades', gradeLevels: ['9', '10'] })
  })

  it('a student inside a picked grade counts once', () => {
    const who = resolveWho([{ kind: 'grade', grade: '9', count: 2 }, aashik], new Map(), roster)
    expect(who.count).toBe(2)
    expect(who.byGrade.get('9')).toBe(2)
    expect(who.target?.kind).toBe('students')
  })

  it('a family waits for its members, then counts each child once', () => {
    const family: WhoToken = { kind: 'family', familyId: 'f', name: 'Ansari' }
    expect(resolveWho([family], new Map(), roster).pending).toBe(true)
    const members = new Map([['f', [{ studentId: 'a', name: 'Aashik' }, { studentId: 'c', name: 'Chitra' }]]])
    const who = resolveWho([family, aashik], members, roster)
    expect(who.count).toBe(2)
    expect(who.byGrade.get('10')).toBe(1)
  })

  it('a family of one child is still the one-child page', () => {
    const members = new Map([['f', [{ studentId: 'a', name: 'Aashik' }]]])
    expect(resolveWho([{ kind: 'family', familyId: 'f', name: 'A' }], members, roster).one?.studentId).toBe('a')
  })
})

describe('periods', () => {
  const months = yearMonths('2026-04-14', 'bs')
  const terms = [
    { id: 't1', name: 'First Term', startDate: '2026-04-14', endDate: '2026-08-16' },
    { id: 't2', name: 'Second Term', startDate: '2026-08-17', endDate: '2026-12-15' },
  ]

  it('several months make one label each; a term or the year makes one', () => {
    const keys = [monthKey(months[7]!), monthKey(months[8]!)]
    expect(labelsOf(periodsOf({ kind: 'months', keys }, months, terms, '2083'), 'bs')).toEqual(['Mangsir 2083', 'Poush 2083'])
    expect(labelsOf(periodsOf({ kind: 'term', termId: 't2' }, months, terms, '2083'), 'bs')).toEqual(['Second Term 2083'])
    expect(labelsOf(periodsOf({ kind: 'year' }, months, terms, '2083'), 'bs')).toEqual(['Year 2083'])
  })

  it('opens on the term the school is in, else this month', () => {
    expect(defaultPick(terms, '2026-11-20', 'bs')).toEqual({ kind: 'term', termId: 't2' })
    expect(defaultPick([], '2026-11-20', 'bs')).toEqual({ kind: 'months', keys: ['2083-08'] })
  })

  it('a term covers the months its days fall in', () => {
    expect(termMonths(terms[1]!, months, 'bs')).toEqual(['2083-05', '2083-06', '2083-07', '2083-08'])
  })

  it('states: billed, now, later, open', () => {
    const today = { year: 2083, month: 8 }
    expect(monthState({ year: 2083, month: 8 }, today, false)).toBe('now')
    expect(monthState({ year: 2083, month: 9 }, today, false)).toBe('later')
    expect(monthState({ year: 2083, month: 7 }, today, false)).toBe('open')
    expect(monthState({ year: 2083, month: 7 }, today, true)).toBe('billed')
    expect(termState(terms[1]!, '2026-11-20', false)).toBe('now')
    expect(termState(terms[0]!, '2026-11-20', false)).toBe('open')
  })

  it('a label is billed when everyone, or every student a grade counts, carries it', () => {
    const invoices = [
      { studentId: 'a', status: 'issued', billingPeriod: 'Mangsir 2083', gradeLevel: '9' },
      { studentId: 'b', status: 'cancelled', billingPeriod: 'Mangsir 2083', gradeLevel: '9' },
    ]
    expect(billedFor('Mangsir 2083', { studentIds: ['a'] }, invoices)).toBe(true)
    expect(billedFor('Mangsir 2083', { studentIds: ['a', 'b'] }, invoices)).toBe(false)
    expect(billedFor('mangsir  2083', { studentIds: [], grades: new Map([['9', 1]]) }, invoices)).toBe(true)
    expect(billedFor('Mangsir 2083', { studentIds: [], grades: new Map([['9', 2]]) }, invoices)).toBe(false)
  })
})

describe('due dates', () => {
  it('presets from the school day; month end is the last day of the school month', () => {
    expect(dueDateOf('in15', '2026-11-20', 'bs')).toBe('2026-12-05')
    expect(dueDateOf('in30', '2026-11-20', 'bs')).toBe('2026-12-20')
    expect(dueDateOf('monthEnd', '2026-11-20', 'ad')).toBe('2026-11-30')
    expect(monthLastDay({ year: 2083, month: 12 }, 'bs')).toBe('2027-04-13')
  })

  it('month end follows a later month being billed, never an earlier one (#752 FIN-12)', () => {
    const dec = [{ kind: 'month' as const, month: { year: 2026, month: 12 } }]
    const oct = [{ kind: 'month' as const, month: { year: 2026, month: 10 } }]
    expect(dueDateOf('monthEnd', '2026-11-20', 'ad', dec)).toBe('2026-12-31')
    expect(dueDateOf('monthEnd', '2026-11-20', 'ad', oct)).toBe('2026-11-30')
    expect(dueDateOf('in15', '2026-11-20', 'ad', dec)).toBe('2026-12-05')
  })
})

describe('repeatedFees', () => {
  const inv = (id: string, issuedDate: string, period: string, fee: string, paid = 0) => ({
    id, invoiceNumber: `INV-${id}`, studentId: 'a', status: 'issued', billingPeriod: period, issuedDate, amountPaid: paid, grandTotal: 20000,
    lineItems: [{ feeStructureId: fee, description: fee === 'adm' ? 'Admission Fee' : 'Tech', total: 20000 }],
  })

  it('a once-ever fee on several invoices keeps the paid copy and lists the rest, oldest first', () => {
    const out = repeatedFees([inv('3', '2026-06-01', 'Second Term 2083', 'adm'), inv('1', '2026-04-20', 'First Term 2083', 'adm'), inv('2', '2026-05-01', 'First Term 2083', 'adm', 500)], new Set(['adm']))
    expect(out).toHaveLength(1)
    expect(out[0]!.keep.id).toBe('2')
    expect(out[0]!.extras.map((i) => i.id)).toEqual(['1', '3'])
    expect(out[0]!.extraAmount).toBe(40000)
    expect(out[0]!.paidExtras).toBe(0)
  })

  it('with nothing paid keeps the oldest; with two paid keeps the older paid one and the other holds its payment', () => {
    const none = repeatedFees([inv('3', '2026-06-01', 'Second Term 2083', 'adm'), inv('1', '2026-04-20', 'First Term 2083', 'adm')], new Set(['adm']))
    expect(none[0]!.keep.id).toBe('1')
    const two = repeatedFees([inv('3', '2026-06-01', 'Second Term 2083', 'adm', 100), inv('1', '2026-04-20', 'First Term 2083', 'adm'), inv('2', '2026-05-01', 'First Term 2083', 'adm', 500)], new Set(['adm']))
    expect(two[0]!.keep.id).toBe('2')
    expect(two[0]!.extras.map((i) => i.id)).toEqual(['1', '3'])
    expect(two[0]!.paidExtras).toBe(1)
  })

  it('a term fee repeats only within the same period', () => {
    expect(repeatedFees([inv('1', '2026-04-20', 'First Term 2083', 'tech'), inv('2', '2026-08-20', 'Second Term 2083', 'tech')], new Set())).toEqual([])
    expect(repeatedFees([inv('1', '2026-04-20', 'First Term 2083', 'tech'), inv('2', '2026-04-21', 'first term 2083', 'tech')], new Set())).toHaveLength(1)
  })

  describe('copyVerdicts', () => {
    const line = (fee: string, description: string) => ({ feeStructureId: fee, description, total: 20000 })
    const copy = (id: string, issuedDate: string, o: Record<string, unknown> = {}) => ({ ...inv(id, issuedDate, 'First Term 2083', 'adm'), ...o })

    it('a copy that only repeats fees, with nothing paid, can be cancelled', () => {
      const repeats = repeatedFees([copy('1', '2026-04-20'), copy('2', '2026-05-01')], new Set(['adm']))
      expect(copyVerdicts(repeats, false).get('2')).toEqual({ hold: undefined, otherFees: [] })
    })

    it('never offers a copy that holds a payment, whatever else it carries', () => {
      const repeats = repeatedFees([copy('1', '2026-04-20', { amountPaid: 900 }), copy('2', '2026-05-01', { amountPaid: 300, status: 'partially_paid' })], new Set(['adm']))
      expect(copyVerdicts(repeats, true).get('2')?.hold).toBe('paid')
    })

    it('keeps a copy that also bills a fee that is not a repeat, naming that fee', () => {
      const repeats = repeatedFees([copy('1', '2026-04-20'), copy('2', '2026-08-20', { billingPeriod: 'Second Term 2083', lineItems: [line('adm', 'Admission Fee'), line('tui', 'Tuition')] })], new Set(['adm']))
      expect(copyVerdicts(repeats, true).get('2')).toEqual({ hold: 'otherFees', otherFees: ['Tuition'] })
    })

    it('a copy repeating two fees with nothing else on it can be cancelled', () => {
      const both = { lineItems: [line('adm', 'Admission Fee'), line('tui', 'Tuition')] }
      const repeats = repeatedFees([copy('1', '2026-04-20', both), copy('2', '2026-05-01', both)], new Set(['adm']))
      expect(repeats).toHaveLength(2)
      expect(copyVerdicts(repeats, false).get('2')?.hold).toBeUndefined()
    })

    it('an overdue copy needs an approver', () => {
      const repeats = repeatedFees([copy('1', '2026-04-20'), copy('2', '2026-05-01', { status: 'overdue' })], new Set(['adm']))
      expect(copyVerdicts(repeats, false).get('2')?.hold).toBe('approver')
      expect(copyVerdicts(repeats, true).get('2')?.hold).toBeUndefined()
    })
  })

  it('finds the student draft for a label', () => {
    const drafts = [{ studentId: 'a', status: 'draft', billingPeriod: 'Second Term 2083' }]
    expect(draftFor(drafts, 'a', 'second term 2083')).toBe(drafts[0])
    expect(draftFor(drafts, 'b', 'Second Term 2083')).toBeUndefined()
  })
})
