import { describe, expect, it } from 'vitest'
import { known, UNAVAILABLE } from '@edforge/api-client/hooks'
import { counterWords, examsToWriteNeed, lateBillsNeed, leaderEyebrow, leaderJobs } from '../leader-page'

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

// Alder Ridge School at 10:48 AM, Wednesday February 10 2027 (admin23 / pr23 dumps).
describe('leader Today side parts', () => {
  it('says the morning eyebrow only in the morning', () => {
    expect(leaderEyebrow('10:48')).toBe('This morning, so far')
    expect(leaderEyebrow('13:05')).toBeNull()
  })

  it('gives the admin the office jobs and the principal the day’s', () => {
    expect(leaderJobs('admin', { takesPayments: true }).map((j) => j.label)).toEqual(['Take a payment', 'Admit a student', 'Message parents'])
    expect(leaderJobs('principal', { takesPayments: false }).map((j) => j.label)).toEqual(['Find a cover', 'Message parents', 'Add an event'])
    expect(leaderJobs('vice-principal', { takesPayments: false }).some((j) => j.glyph === 'payment')).toBe(false)
  })

  it('says late invoices only from both figures', () => {
    expect(lateBillsNeed(known(24), known(143280), usd)).toEqual({
      key: 'late-bills', title: '24 invoices are late', sub: '$143,280', subTone: 'warning',
      action: { label: 'See 24 late invoices', to: 'accounts/by-bill#late' },
    })
    expect(lateBillsNeed(UNAVAILABLE, known(143280), usd)).toBeNull()
    expect(lateBillsNeed(known(24), known(143280), usd, 72)!.sub).toBe('$143,280 · up to 72 days late')
  })

  it('says the counter in the approved words', () => {
    const c = counterWords({ count: 14, total: 38400, asOf: '10:48', latest: [
      { paymentId: 'p1', who: 'Blake Bennett, 10 A', method: 'Card', at: '10:41', amount: 5100 },
      { paymentId: 'p2', who: 'Amelia Adams, 9 C', method: 'Apple Pay', at: '10:22', amount: 7950 },
    ] }, usd)!
    expect(c.summary).toBe('14 payments, $38,400, as of 10:48 AM.')
    expect(c.rows.map((r) => [r.title, r.sub, r.value, r.initials])).toEqual([['Blake Bennett, 10 A', 'Card · 10:41 AM', '$5,100', 'BB'], ['Amelia Adams, 9 C', 'Apple Pay · 10:22 AM', '$7,950', 'AA']])
    expect(counterWords({ count: 1, total: 5100, asOf: '10:48', latest: [{ paymentId: 'p1', who: 'Blake Bennett', method: '', at: '10:41', amount: 5100 }] }, usd)!.rows[0].sub).toBe('10:41 AM')
    expect(c.foot).toEqual({ text: 'Latest 2 of 14', label: 'See all', to: 'payments', aria: 'See all payments this morning, in Finance' })
  })
})

describe('examsToWriteNeed', () => {
  const winter = { examName: 'Winter term exams', startDate: '2027-02-12', papersNotWritten: 4, papersWithoutWriter: 4 }
  it('says the soonest exam with papers to write, in the approved words', () => {
    expect(examsToWriteNeed([winter], '2027-02-10')).toEqual({
      key: 'exams-to-write', title: '4 exams aren’t written yet', sub: 'Winter term exams begin Friday, Feb 12', action: { label: 'Assign 4 teachers', to: 'exam' },
    })
  })
  it('offers no Assign when every paper has a writer, and nothing once the exam has begun', () => {
    expect(examsToWriteNeed([{ ...winter, papersWithoutWriter: 0 }], '2027-02-10')?.action).toBeUndefined()
    expect(examsToWriteNeed([winter], '2027-02-13')).toBeNull()
  })
})
