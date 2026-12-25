import { describe, expect, it } from 'vitest'
import type { BellPeriod, CalendarItem } from '@edforge/ui'
import { addKinds, around, clashOf, draftItem, endsTooSoon, firstDraft, isReady, newEventOf, startingAt, whenItFalls, withKind, type Draft } from '../draft'
import { ADD_WORDS } from '../words'

const DAY = '2027-02-11'
const clock = { date: '2027-02-10', minute: 648 }
const bell: BellPeriod[] = [
  { id: 'p1', name: 'Period 1', start: 570, end: 615 },
  { id: 'p2', name: 'Period 2', start: 615, end: 735 },
]
const on = (id: string, start: number, end: number, where?: string): CalendarItem => ({ id, kind: 'school', title: id, start: DAY, startMinute: start, endMinute: end, ...(where && { where }) })
const setUp = on('Science fair set-up', 540, 720, 'Gym')
const screening = on('Hearing screening', 735, 825, 'Health room')
const base: Draft = { ...firstDraft(['school'], DAY, clock, bell), title: 'Science fair judging', where: 'gym' }

describe('who may add', () => {
  it('gives each role only its own kinds', () => {
    expect(addKinds('principal')).toEqual(['school', 'club', 'drill', 'meeting', 'deadline', 'holiday'])
    expect(addKinds('accountant')).toEqual(['fees'])
    for (const role of ['teacher', 'nurse', 'counselor', 'staff', 'student', 'parent'] as const) expect(addKinds(role)).toEqual([])
  })
})

describe('a new draft', () => {
  it('starts after the day’s last class, or after now when today is later', () => {
    expect(firstDraft(['school'], DAY, clock, bell)).toMatchObject({ date: DAY, start: 750, end: 780, allDay: false, staff: false, families: true })
    expect(firstDraft(['school'], clock.date, { ...clock, minute: 905 }, bell).start).toBe(930)
    expect(firstDraft(['school'], DAY, clock, []).start).toBe(540)
  })

  it('never starts on a day that has gone', () => {
    expect(firstDraft(['school'], '2027-02-01', clock, bell).date).toBe(clock.date)
  })

  it('takes the whole day for a fee date and a day off', () => {
    expect(firstDraft(['fees'], DAY, clock, bell).allDay).toBe(true)
    const off = withKind(base, 'holiday')
    expect(off).toMatchObject({ allDay: true, families: true })
    expect(withKind(off, 'school')).toMatchObject({ allDay: false, families: true })
  })

  it('keeps a staff meeting with the staff', () => {
    const meeting = withKind(base, 'meeting')
    expect(meeting.staff).toBe(true)
    expect(withKind(meeting, 'club').staff).toBe(false)
    expect(withKind({ ...base, staff: true }, 'club').staff).toBe(true)
    expect(withKind({ ...base, families: false }, 'club').families).toBe(false)
  })
})

describe('when it is', () => {
  it('keeps its length when the start moves', () => {
    expect(startingAt({ ...base, start: 660, end: 720 }, 780)).toMatchObject({ start: 780, end: 840 })
    expect(startingAt({ ...base, start: 660, end: 600 }, 780)).toMatchObject({ end: 810 })
  })

  it('can’t end before it starts', () => {
    const bad = { ...base, end: base.start }
    expect([endsTooSoon(bad), isReady(bad), isReady(base), isReady({ ...base, title: '  ' })]).toEqual([true, false, true, false])
    expect(endsTooSoon({ ...bad, allDay: true })).toBe(false)
  })

  it('says where that falls in the school’s day', () => {
    expect(whenItFalls(base, bell)).toBe('After classes end at 12:15 PM')
    expect(whenItFalls({ ...base, start: 620 }, bell)).toBe('Period 2')
    expect(whenItFalls({ ...base, start: 500 }, bell)).toBe('Before school')
    expect(whenItFalls({ ...base, allDay: true }, bell)).toBeUndefined()
    expect(whenItFalls(base, [])).toBeUndefined()
  })
})

describe('something else in the same place', () => {
  const clashing = { ...base, start: 660, end: 720 }
  it('is named, with the next half hour the place is free', () => {
    expect(clashOf(clashing, [setUp, screening])).toEqual({ item: setUp, free: 720 })
    expect(clashOf(clashing, [setUp, on('Practice', 725, 800, 'The Gym')])!.free).toBe(810)
    expect(ADD_WORDS.inUse('gym', setUp.title, '12:00 PM')).toBe('The gym is in use then: Science fair set-up runs to 12:00 PM.')
    expect(ADD_WORDS.inUse('Room 203', 'Chess', '4:00 PM')).toBe('Room 203 is in use then: Chess runs to 4:00 PM.')
  })

  it('needs the same place, day and time', () => {
    expect(clashOf({ ...clashing, where: 'Library' }, [setUp])).toBeUndefined()
    expect(clashOf({ ...clashing, where: '' }, [setUp])).toBeUndefined()
    expect(clashOf({ ...clashing, date: '2027-02-12' }, [setUp])).toBeUndefined()
    expect(clashOf({ ...clashing, start: 720, end: 750 }, [setUp])).toBeUndefined()
  })
})

describe('what stands around it', () => {
  const day = [screening, setUp, on('Meetings', 780, 960)]
  it('is the one before and the one after', () => {
    expect(around(base, day).map((item) => item.title)).toEqual(['Hearing screening', 'Science fair judging', 'Meetings'])
  })

  it('leads with what is in its way', () => {
    const clashing = { ...base, start: 660, end: 720 }
    expect(around(clashing, day, clashOf(clashing, day)).map((item) => item.title)).toEqual(['Science fair set-up', 'Science fair judging', 'Hearing screening'])
  })

  it('waits for a title, and is not for a whole day', () => {
    expect(around({ ...base, title: '' }, day)).toEqual([])
    expect(around({ ...base, allDay: true }, day)).toEqual([])
    expect(draftItem(withKind(base, 'holiday'))).toBeUndefined()
  })
})

describe('what is sent', () => {
  it('trims the words and leaves out what is empty', () => {
    expect(newEventOf({ ...base, title: ' Judging ', where: ' Gym ' }, true)).toEqual({ kind: 'school', title: 'Judging', date: DAY, isAllDay: false, startTime: '12:30', endTime: '13:00', location: 'Gym', audience: 'whole_school' })
    expect(newEventOf({ ...withKind(base, 'holiday'), notes: 'x' }, true)).toEqual({ kind: 'holiday', title: 'Science fair judging', date: DAY, isAllDay: true, notes: 'x', audience: 'whole_school' })
    expect(newEventOf(withKind(base, 'meeting'), true).audience).toBe('staff')
  })

  it('keeps a whole-school event from families only where the school may', () => {
    const hidden = { ...base, families: false }
    expect(newEventOf(hidden, true)).toMatchObject({ audience: 'whole_school', familiesSee: false })
    expect(newEventOf(hidden, false)).not.toHaveProperty('familiesSee')
    expect(newEventOf({ ...hidden, staff: true }, true)).not.toHaveProperty('familiesSee')
  })
})
