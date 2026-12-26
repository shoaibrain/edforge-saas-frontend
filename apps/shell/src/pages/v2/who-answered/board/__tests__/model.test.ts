import { describe, expect, it } from 'vitest'
import { BOARD_NOTICES, boardReceipts } from '../../../../../../../../test-utils/fixtures/sample-school/notice-board'
import { audienceLabel, byRole, forLine, grouped, ribbon, when } from '../model'

const NOW = Date.parse('2027-02-10T18:06:00.000Z')
const ZONE = 'America/Denver'

describe('notice board model', () => {
  it('groups by what each notice is now', () => {
    expect(grouped(BOARD_NOTICES, NOW).map((g) => [g.title, g.rows.length])).toEqual([['Scheduled', 1], ['Live', 3], ['Drafts', 1], ['Taken down', 1]])
  })

  it('moves an ended notice off the live group', () => {
    const ended = { ...BOARD_NOTICES[0], expiresAt: '2027-02-10T17:00:00.000Z' }
    expect(grouped([ended], NOW)[0].title).toBe('Taken down')
  })

  it('says when in the school’s day', () => {
    expect(when('2027-02-10T14:00:00.000Z', NOW, ZONE)).toBe('Today, 7:00 AM')
    expect(when('2027-02-09T20:15:00.000Z', NOW, ZONE)).toBe('Yesterday, 1:15 PM')
  })

  it('names who a notice is for', () => {
    expect(audienceLabel(BOARD_NOTICES[3])).toBe('Families · Grades 6 to 12')
    expect(forLine(BOARD_NOTICES[1], 'Alder Ridge School')).toBe('For all staff · Please acknowledge')
  })

  it('counts reads by role', () => {
    const bus = boardReceipts(BOARD_NOTICES[0].noticeId)
    expect(byRole('families', bus.items)).toEqual([{ label: 'Parents', read: 27, acknowledged: 19 }, { label: 'Students', read: 4, acknowledged: 3 }])
    const closed = boardReceipts(BOARD_NOTICES[2].noticeId)
    expect(byRole('school', closed.items).map((r) => r.read)).toEqual([171, 18, 25])
  })

  it('keeps every mark on the line', () => {
    const marks = ribbon('2027-02-10T14:00:00.000Z', boardReceipts(BOARD_NOTICES[0].noticeId).items, NOW)
    expect(marks.every((m) => m.at >= 0 && m.at <= 100)).toBe(true)
  })
})
