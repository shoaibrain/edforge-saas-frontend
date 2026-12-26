import { describe, expect, it } from 'vitest'
import type { ApprovalInboxItemDto } from '@aibrains/shared-types'
import { refundsNeed, resultsNeed } from '../model/waiting'

const money = (n: number) => `$${n.toLocaleString('en-US')}`
const send = { method: 'PATCH' as const, path: '/x' }
const result = (id: string, examName: string, approve = true): ApprovalInboxItemDto => ({
  kind: 'results_publish', id, title: examName, ...(approve && { approve: send }), results: { examName, academicYearId: 'y', endDate: '2027-02-01' },
})
const finance = (id: string, type: string, amount: number, approve = true): ApprovalInboxItemDto => ({
  kind: 'finance', id, title: type, ...(approve && { approve: send }), finance: { type, summary: 'Bus fee paid twice', studentIds: ['s'], amount, currency: 'USD' },
} as ApprovalInboxItemDto)

describe('results to publish', () => {
  it('names the one exam and opens it', () => {
    expect(resultsNeed([result('e1', 'Unit test 2')])).toMatchObject({ title: 'Unit test 2 results are ready to publish', sub: 'The test ended Monday, Feb 1', action: { label: 'Check and publish', to: 'exam', params: { examId: 'e1' } } })
  })
  it('counts several and opens the panel', () => {
    expect(resultsNeed([result('e1', 'Unit test 2'), result('e2', 'Unit test 3')])).toMatchObject({ title: '2 sets of results are ready to publish', sub: 'Unit test 2 and Unit test 3', action: { to: 'approvals' } })
  })
  it('draws nothing with nothing this person can publish', () => {
    expect(resultsNeed([])).toBeNull()
    expect(resultsNeed([result('e1', 'Unit test 2', false)])).toBeNull()
  })
})

describe('refunds waiting', () => {
  it('says whose it is, why and how much', () => {
    expect(refundsNeed([finance('r', 'refund', 1140), finance('a', 'agreement', 5000)], money, { student: 'Blake Bennett', askedOn: '2027-02-09', today: '2027-02-10' })).toMatchObject({
      title: '1 refund is waiting', sub: 'Blake Bennett · $1,140 · asked for yesterday', action: { label: 'Review 1 refund', to: 'approvals' },
    })
  })
  it('says the day when it was asked earlier, and leaves out what it lacks', () => {
    expect(refundsNeed([finance('r', 'refund', 1140)], money, { askedOn: '2027-02-01', today: '2027-02-10' })?.sub).toBe('$1,140 · asked for Monday, Feb 1')
  })
  it('adds up several', () => {
    expect(refundsNeed([finance('r', 'refund', 1140), finance('q', 'refund', 60)], money)).toMatchObject({ title: '2 refunds are waiting', sub: '$1,200' })
  })
  it('draws nothing for a refund this person cannot approve', () => {
    expect(refundsNeed([finance('r', 'refund', 1140, false)], money)).toBeNull()
  })
})
