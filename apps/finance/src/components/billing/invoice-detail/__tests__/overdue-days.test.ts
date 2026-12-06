/**
 * "Nd late" counts calendar days in the school's time zone (#752 CAL-6): a
 * viewer in Chicago (UTC−6) sees the same count as one in Kathmandu.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { Invoice } from '@edforge/types'
import { overdueDaysOf } from '../invoice-detail-utils'

const originalTz = process.env.TZ

const invoice = (dueDate: string) => ({ dueDate, status: 'issued', amountDue: 1000 }) as unknown as Invoice

// 21:00 on Thursday 3 December in Chicago is 08:45 on Friday 4 December (18 Mangsir 2083) in Kathmandu.
const INSTANT = new Date('2026-12-04T03:00:00Z')

afterEach(() => {
  process.env.TZ = originalTz
})

describe('overdueDaysOf', () => {
  it.each(['America/Chicago', 'Asia/Kathmandu'])('counts the school days late with the device in %s', (deviceZone) => {
    process.env.TZ = deviceZone
    expect(overdueDaysOf(invoice('2026-12-01'), INSTANT, 'Asia/Kathmandu')).toBe(3)
    expect(overdueDaysOf(invoice('2026-12-04'), INSTANT, 'Asia/Kathmandu')).toBe(0)
    expect(overdueDaysOf(invoice('2026-12-01'), '2026-12-04', 'Asia/Kathmandu')).toBe(3)
  })

  it('reads a timestamp due date as its day in the school zone', () => {
    process.env.TZ = 'America/Chicago'
    // 20:00 UTC on 2 December is 01:45 on 3 December in Kathmandu: one day late on the 4th.
    expect(overdueDaysOf(invoice('2026-12-02T20:00:00Z'), '2026-12-04', 'Asia/Kathmandu')).toBe(1)
  })

  it('is 0 when not yet due, settled, or unreadable', () => {
    expect(overdueDaysOf(invoice('2026-12-10'), '2026-12-04', 'Asia/Kathmandu')).toBe(0)
    expect(overdueDaysOf({ ...invoice('2026-12-01'), status: 'paid' } as Invoice, '2026-12-04')).toBe(0)
    expect(overdueDaysOf(invoice('not a date'), '2026-12-04')).toBe(0)
  })
})
