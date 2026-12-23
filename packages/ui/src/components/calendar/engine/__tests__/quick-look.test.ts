import { describe, expect, it } from 'vitest'
import { createKindRegistry, quickLookOf, type BellPeriod, type CalendarItem, type QuickLookOptions } from '..'

const bell: BellPeriod[] = [{ id: 'p1', name: 'Period 1', start: 570, end: 615 }]
const options: QuickLookOptions = {
  kinds: createKindRegistry(),
  bell,
  formatDays: (start, end) => (end ? `${start} to ${end}` : start),
  formatTime: (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`,
}
const look = (more: Partial<CalendarItem>, extra: Partial<QuickLookOptions> = {}) => quickLookOf({ id: 'a', kind: 'academic', title: 'Mock interviews', start: '2027-02-11', ...more }, { ...options, ...extra })

describe('quickLookOf', () => {
  it('says when, with the period it starts in, then where, who and the status', () => {
    const it = look({ startMinute: 570, endMinute: 690, where: 'Library', who: '34 students', status: { word: '3 haven’t seen it', tone: 'warning' }, say: 'Six visitors.' })
    expect(it).toMatchObject({ when: '2027-02-11', time: '9:30 to 11:30 · Period 1', say: 'Six visitors.' })
    expect(it.facts).toEqual([
      { label: 'Where', value: 'Library' },
      { label: 'Who', value: '34 students' },
      { label: 'Status', value: '3 haven’t seen it', tone: 'warning' },
    ])
  })

  it('names the time around the bell, and only what it knows', () => {
    expect(look({ startMinute: 540 }).time).toBe('9:00 · Before school')
    expect(look({ startMinute: 700, endMinute: 760 }).time).toBe('11:40 to 12:40 · After school')
    expect(look({ startMinute: 700 }, { bell: [] }).time).toBe('11:40')
    expect(look({}).facts).toEqual([])
    expect(look({})).not.toHaveProperty('say')
  })

  it('reads a leave as a run of whole days, and calls who by the kind’s own word', () => {
    const it = look({ kind: 'leave', end: '2027-02-12', who: 'Science' })
    expect(it).toMatchObject({ when: '2027-02-11 to 2027-02-12', time: 'All day' })
    expect(it.facts).toEqual([{ label: 'Role', value: 'Science' }])
  })

  it('says who set an organization’s item, and that others can’t move it', () => {
    const item = { kind: 'exam', fromOrganization: true, say: 'Papers are ready.' }
    const other = look(item, { organization: { schools: 300 } })
    expect(other.facts[0]).toEqual({ label: 'Set by', value: 'The organization, for all 300 schools' })
    expect(other.say).toBe('Papers are ready. Only the organization can move it.')
    expect(look(item, { organization: { schools: 300, mayChange: true } }).say).toBe('Papers are ready.')
  })
})
