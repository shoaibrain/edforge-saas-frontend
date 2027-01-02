import { describe, expect, it } from 'vitest'
import { money, recordPersona, recordSees, term, unexplained, termMonths } from './record'

const bill = (id: string, dueDate: string, amountDue: number, status = 'sent') => ({ id, dueDate, amountDue, grandTotal: 100, status })

describe('who reads what on a student record', () => {
  it('reads the record as the widest of the reader’s roles', () => {
    expect(recordPersona(['parent', 'teacher'])).toBe('teacher')
    expect(recordPersona([])).toBe('staff')
  })

  it('keeps health, fees and marks to those who may read them', () => {
    expect(recordSees('teacher')).toMatchObject({ health: false, alert: true, fees: false, grades: true })
    expect(recordSees('accountant')).toMatchObject({ health: false, alert: false, fees: true, takePayment: true, grades: false })
    expect(recordSees('staff')).toMatchObject({ health: false, fees: false, grades: false, demographics: false })
    expect(recordSees('parent')).toMatchObject({ family: true, fees: true, takePayment: false, health: true })
    expect(recordSees('student')).toMatchObject({ family: true, fees: false })
  })
})

describe('the term in figures', () => {
  const t = term([
    { date: '2027-01-11', status: 'late', sectionId: 'maths' },
    { date: '2027-01-11T00:00:00Z', status: 'present' },
    { date: '2027-01-12', status: 'absent' },
    { date: '2027-01-13', status: 'excused', notes: 'Dentist' },
  ])

  it('takes one mark a day, the school’s over a class period’s', () => {
    expect(t.days).toHaveLength(3)
    expect(t.late).toHaveLength(0)
    expect(t.rate).toBe(33)
  })

  // The school's day mark reads "present" for a student who came late.
  it('reads a day as late when a class period has it late, with the first arrival', () => {
    const day = term(
      [{ date: '2027-01-11', status: 'present' }, { date: '2027-01-12', status: 'absent' }],
      [
        { date: '2027-01-11', status: 'late', checkInTime: '10:20' },
        { date: '2027-01-11', status: 'tardy', checkInTime: '09:42' },
        { date: '2027-01-12', status: 'late' },
      ],
    )
    expect(day.late).toEqual([expect.objectContaining({ date: '2027-01-11', at: '09:42' })])
    expect(day.absent.map((d) => d.date)).toEqual(['2027-01-12'])
    expect(day.rate).toBe(50)
  })

  it('asks only about absences nobody gave a reason for', () => {
    expect(unexplained(t).map((d) => d.date)).toEqual(['2027-01-12'])
  })

  it('takes the class and the reason of a day away from the class registers', () => {
    const day = { date: '2027-01-20', status: 'absent' }
    const marked = { date: '2027-01-20T00:00:00Z', status: 'absent', sectionId: 'reg-1' }
    expect(term([day], [marked]).absent[0]).toMatchObject({ classIds: ['reg-1'], reason: undefined })
    expect(term([day], [{ ...marked, excuseReason: 'medical' }]).absent[0]!.reason).toBe('medical')
  })

  it('has no rate before a day is marked', () => {
    expect(term([]).rate).toBeNull()
  })
})

describe('what is owed', () => {
  it('leaves out drafts, cancelled and written-off bills, and names the oldest late one', () => {
    const m = money(
      [bill('a', '2027-01-01', 40), bill('b', '2027-02-01', 60), bill('c', '2027-03-01', 20), bill('d', '2026-12-01', 99, 'draft'), bill('e', '2026-12-01', 99, 'written_off')],
      '2027-02-10',
    )
    expect(m.owing).toBe(120)
    expect(m.late).toEqual({ bill: expect.objectContaining({ id: 'a' }), days: 40 })
    expect(m.bills.map((b) => b.id)).not.toContain('d')
  })
})

describe('termMonths', () => {
  const mark = (date: string, status: 'present' | 'absent' = 'present') => ({ date, status })

  it('reads the school’s week from the marks and never calls an unmarked day present', () => {
    // Sunday to Friday, as some schools run.
    const [jan] = termMonths([mark('2027-01-03'), mark('2027-01-04', 'absent'), mark('2027-01-05'), mark('2027-01-06'), mark('2027-01-07'), mark('2027-01-08'), mark('2027-01-12')], '2027-01-13')
    expect(jan!.cells).toHaveLength(31)
    expect(jan!.cells.slice(2, 4)).toEqual(['present', 'absent'])
    expect(jan!.cells[8]).toBe('off')
    expect(jan!.cells[9]).toBe('none')
    expect(jan!.cells[10]).toBe('none')
    expect(jan!.cells[12]).toBe('today')
    expect(jan!.cells[13]).toBe('ahead')
  })
})

describe('termMonths in another calendar', () => {
  it('cuts the strip where the school month turns, not the Gregorian one', () => {
    // As Bikram Sambat does: a new month in the middle of January.
    const monthOf = (date: string) => (date < '2027-01-15' ? 'poush' : 'magh')
    const out = termMonths([{ date: '2027-01-14', status: 'present' }, { date: '2027-01-15', status: 'absent' }], '2027-01-15', (d) => (d < '2027-01-10' ? 'mangsir' : d < '2027-02-13' ? monthOf(d) : 'falgun'))
    expect(out.map((m) => m.month)).toEqual(['2027-01-10', '2027-01-15'])
    expect(out[0]!.cells).toHaveLength(5)
    expect(out[1]!.cells).toHaveLength(29)
  })
})
