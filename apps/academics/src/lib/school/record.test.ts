import { describe, expect, it } from 'vitest'
import { money, recordPersona, recordSees, term, unexplained } from './record'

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

  it('asks only about absences nobody gave a reason for', () => {
    expect(unexplained(t).map((d) => d.date)).toEqual(['2027-01-12'])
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
