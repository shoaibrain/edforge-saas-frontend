import { describe, expect, it } from 'vitest'
import type { ApprovalInboxItemDto } from '@aibrains/shared-types'
import { approvalsInbox } from '../../../../../../../../test-utils/fixtures/sample-school/waiting'
import { rowOf, rowsOf, uncounted } from '../model'

const TODAY = '2027-02-10'
const items = approvalsInbox('principal', 'leader').items

describe('rowsOf', () => {
  it('words the sample school’s waiting leave in the approved groups, earliest first', () => {
    const rows = rowsOf(items, TODAY, true)
    const staff = rows.filter((r) => r.group === 'staff')
    expect(staff.map((r) => r.title)).toEqual(['Angelina Turner', 'Richard Brennan', 'Claire Greene'])
    expect(staff.every((r) => r.approve?.label.startsWith('Approve ') && r.decline)).toBe(true)
  })

  it('leaves money out for someone who doesn’t see it', () => {
    expect(rowsOf(items, TODAY, false).some((r) => r.group === 'money')).toBe(false)
  })

  it('opens a fee agreement on its page, since it can’t be activated from a row', () => {
    const agreement = { kind: 'finance', id: 'a', title: 'Activate fee agreement', approve: { method: 'POST', path: '/finance/schools/s/agreements/a/activate' }, finance: { type: 'agreement', summary: 'Sibling rate', studentIds: ['st'] } } as ApprovalInboxItemDto
    const row = rowOf(agreement, TODAY)
    expect(row?.approve).toBeUndefined()
    expect(row?.link).toEqual({ to: 'accounts', label: 'Open in Finance' })
  })

  it('never sends a staff leave decision to any other route', () => {
    const wrong = { ...items.find((i) => i.kind === 'staff_leave')!, approve: { method: 'POST' as const, path: '/staff/x/delete' } }
    expect(rowOf(wrong, TODAY)?.approve).toBeUndefined()
  })
})

describe('uncounted', () => {
  it('says what isn’t in the total', () => {
    expect(uncounted(['payment plans and refunds'])).toBe('Payment plans and refunds aren’t counted until they load')
    expect(uncounted(['staff leave'])).toBe('Staff leave isn’t counted until it loads')
    expect(uncounted(['staff leave', 'results'])).toBe('Staff leave and results aren’t counted until they load')
  })
})
