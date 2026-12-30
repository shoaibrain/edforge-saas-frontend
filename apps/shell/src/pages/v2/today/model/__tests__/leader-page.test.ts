import { describe, expect, it } from 'vitest'
import { known, UNAVAILABLE } from '@edforge/api-client/hooks'
import { counterWords, examsToWriteNeed, lateBillsNeed, leaderEyebrow, leaderJobs, latestAtCounter, classOf, paymentsTaken, takenPayments, counterTitle } from '../leader-page'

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
    expect(c.foot).toEqual({ text: 'Latest 2 of 14', label: 'See all', to: 'payments', aria: 'See all of today’s payments, in Finance' })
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

describe('the counter', () => {
  const paid = (id: string, status: string, paidAt: string) => ({ id, status, paidAt, studentName: 'Ethan Carter', amount: 100, gateway: 'cash' }) as never

  it('counts only money taken, not voided, failed or waiting payments', () => {
    expect(paymentsTaken({ completed: { count: 0 }, partiallyRefunded: { count: 0 } })).toBe(0)
    expect(paymentsTaken({ completed: { count: 14 }, partiallyRefunded: { count: 1 } })).toBe(15)
  })

  it('lists only today’s taken payments, on the school’s calendar', () => {
    const rows = latestAtCounter([paid('v', 'cancelled', '2027-02-10T17:00:00Z'), paid('y', 'completed', '2027-02-10T06:00:00Z'), paid('a', 'completed', '2027-02-10T17:30:00Z')], '2027-02-10', 'America/Denver')
    // 06:00Z on the 10th is still the 9th in Denver.
    expect(rows.map((r) => [r.paymentId, r.at])).toEqual([['a', '10:30']])
  })

  it('keeps a payment saved with only its day on that day, with no clock time', () => {
    // Read as midnight UTC, this day would be the 9th in Denver.
    const rows = latestAtCounter([paid('d', 'completed', '2027-02-10')], '2027-02-10', 'America/Denver')
    expect(rows.map((r) => [r.paymentId, r.at])).toEqual([['d', '']])
  })

  it('puts a counter payment, saved with only its day, where it was recorded among the day’s others', () => {
    const counter = (id: string, createdAt: string) => ({ ...(paid(id, 'completed', '2027-02-10') as object), createdAt }) as never
    const rows = latestAtCounter([paid('online', 'completed', '2027-02-10T16:00:00Z'), counter('early', '2027-02-10T15:00:00Z'), counter('newest', '2027-02-10T21:32:00Z')], '2027-02-10', 'America/Denver')
    expect(rows.map((r) => r.paymentId)).toEqual(['newest', 'online'])
  })

  it('finds today’s payments behind any number of older records the server lists first', async () => {
    // The server's order: by status, then date, newest first.
    const stored = [
      ...Array.from({ length: 22 }, (_, i) => paid(`r${i}`, 'refunded', '2026-09-01T17:00:00Z')),
      paid('p', 'partially_refunded', '2027-02-10T16:00:00Z'), paid('b', 'completed', '2027-02-10T17:30:00Z'), paid('a', 'completed', '2027-02-10T15:00:00Z'),
    ] as { status: string }[]
    const read = async (status: string) => ({ items: stored.filter((x) => x.status === status).slice(0, 5) as never[] })
    expect(latestAtCounter(await takenPayments({ completed: { count: 2 }, partiallyRefunded: { count: 1 } }, read), '2027-02-10', 'America/Denver').map((r) => r.paymentId)).toEqual(['b', 'p'])
  })
})

it('names the counter for the morning only before noon', () => {
  expect(counterTitle('11:59')).toBe('The counter this morning')
  expect(counterTitle('12:00')).toBe('The counter today')
  expect(counterTitle(undefined)).toBe('The counter today')
})

describe("a payer's row", () => {
  it('names the class the student belongs to, not a course', () => {
    expect(classOf([{ courseId: 'c', sectionName: 'Art' }, { sectionName: 'Grade 10 A' }])).toBe('10 A')
    expect(classOf([{ sectionName: 'Kindergarten B' }])).toBe('K B')
    expect(classOf(undefined)).toBeUndefined()
  })

  it('says whether a card or a phone wallet paid', () => {
    const paid = (over: object) => ({ id: 'p', studentName: 'Amelia Adams', studentId: 's', status: 'completed', paidAt: '2027-02-10T17:22:00.000Z', amount: 1, gateway: 'stripe', ...over })
    const method = (over: object) => latestAtCounter([paid(over) as never], '2027-02-10', 'America/Denver')[0]!.method
    expect([method({ paidWith: 'card' }), method({ paidWith: 'phone_wallet' }), method({}), method({ gateway: 'card' }), method({ gateway: 'cheque' })]).toEqual(['Card', 'Phone wallet', '', 'Card', 'Check'])
  })
})
