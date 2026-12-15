import { describe, expect, it } from 'vitest'
import { examWindow, planYear } from './year-plan'
import type { Term } from './dates'

const terms: Term[] = [
  { id: 't1', name: 'First Term', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-31', examStartDate: '2026-07-20', examEndDate: '2026-07-30' },
  { id: 't2', name: 'Second Term', sequence: 2, startDate: '2026-08-01', endDate: '2026-11-15' },
  { id: 't3', name: 'Third Term', sequence: 3, startDate: '2026-11-16', endDate: '2027-02-28', examStartDate: '2027-02-15', examEndDate: '2027-02-26' },
]
const words = (type: string) => ({ ordinals: ['First', 'Second', 'Third'], typeLabel: type === 'terminal' ? 'Terminal Exam' : type === 'final' ? 'Final Exam' : type === 'unit_test' ? 'Unit Test' : 'Monthly Test' })
const base = { terms, grades: ['1', '2'], existingNames: [] as string[], yearLabel: '2083', words, isWholeSchool: true }

describe('planYear', () => {
  it('uses the exam window, else the last week of the term', () => {
    expect(examWindow(terms[0]!)).toEqual({ start: '2026-07-20', end: '2026-07-30' })
    expect(examWindow(terms[1]!)).toEqual({ start: '2026-11-09', end: '2026-11-15' })
  })

  it('plans one terminal a term for terminals only, each inside its term', () => {
    const plan = planYear({ ...base, scheme: 'terminals' })
    expect(plan.map((p) => p.name)).toEqual(['First Terminal Exam', 'Second Terminal Exam', 'Third Terminal Exam'])
    for (const p of plan) {
      const t = terms.find((x) => x.id === p.termId)!
      expect(p.startDate >= t.startDate && p.endDate <= t.endDate && p.startDate <= p.endDate).toBe(true)
    }
  })

  it('puts a unit test mid-term and the Final in the last term instead of a terminal', () => {
    const plan = planYear({ ...base, scheme: 'unitFinal' })
    expect(plan.filter((p) => p.type === 'unit_test')).toHaveLength(3)
    expect(plan.filter((p) => p.type === 'terminal').map((p) => p.termId)).toEqual(['t1', 't2'])
    expect(plan.filter((p) => p.type === 'final').map((p) => p.termId)).toEqual(['t3'])
    for (const p of plan.filter((x) => x.type === 'unit_test')) {
      const win = examWindow(terms.find((x) => x.id === p.termId)!)
      expect(p.endDate < win.start).toBe(true)
    }
  })

  it('plans monthly tests before each exam window, with distinct names', () => {
    const plan = planYear({ ...base, scheme: 'monthly' })
    const monthly = plan.filter((p) => p.type === 'monthly_test')
    expect(monthly.length).toBeGreaterThanOrEqual(6)
    expect(new Set(plan.map((p) => p.name)).size).toBe(plan.length)
    for (const p of monthly) expect(p.startDate <= p.endDate).toBe(true)
  })

  it('marks an exam whose name already exists, and plans nothing without grades', () => {
    const plan = planYear({ ...base, scheme: 'terminals', existingNames: ['first terminal exam'] })
    expect(plan.map((p) => p.existing)).toEqual([true, false, false])
    expect(planYear({ ...base, scheme: 'terminals', grades: [] })).toEqual([])
  })
})
