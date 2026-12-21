/**
 * The calendar's v1 source, URL state and layer rules (#717 CK-05, CA-01, CA-06).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { can } from '@edforge/abac'
import { bsRange } from '@edforge/date-utils'
import type { SchoolRole, UserIdentity } from '@edforge/types'
import { formatLayers, parseLayers, validateCalendarSearch } from '../search'
import { canOpenSchool, isPortalOnly, portalCalendarPath } from '../access'
import {
  layerStorageKey,
  permittedLayers,
  readStoredLayers,
  visibleLayers,
  writeStoredLayers,
} from '../layers'
import { closureRuns, mergeRange, termFor, termsIn, type DayStatus } from '../source'
import { blockEvent, createV1Source, ledgerChunk, mergedChunk, termsChunk } from '../v1'
import { shiftMonth } from '../useCalendarRanges'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../api', () => ({ apiGet }))

const SCHOOL = 'school-sm'
const words = {
  closed: (reason: string) => ({ holiday: 'Holiday', vacation: 'Vacation', break: 'Break' })[reason] ?? 'Closed',
  examWeek: (term: string) => `Exam week · ${term}`,
  marksDue: (term: string) => `Marks due · ${term}`,
  reportCards: (term: string) => `Report cards · ${term}`,
  onLeave: (count: number, names: readonly string[]) => (names.length ? `On leave: ${names.join(', ')}` : `${count} on leave`),
}

function person(role: SchoolRole | null, globalRole: UserIdentity['globalRole'] = 'StandardUser'): UserIdentity {
  return {
    id: `u-${role ?? globalRole}`,
    name: 'Test Person',
    email: 'person@example.edu',
    tenantId: 't',
    globalRole,
    assignments: role ? { [SCHOOL]: role } : {},
  } as UserIdentity
}

const ROLES = {
  TenantAdmin: person(null, 'TenantAdmin'),
  Principal: person('Principal'),
  Teacher: person('Teacher'),
  Accountant: person('Accountant'),
  Parent: person('Parent'),
  Student: person('Student'),
}

/** Ashadh 2083 has 32 days: 2026-06-15 to 2026-07-16. */
const ASHADH = bsRange(2083, 3)!

function ledgerDays(range: { start: string; end: string }, closed: Record<string, DayStatus['reason']>) {
  const days = []
  for (let d = range.start; d <= range.end; d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) {
    const weekday = new Date(`${d}T00:00:00Z`).getUTCDay()
    const reason = closed[d] ?? (weekday === 6 ? 'weekend' : undefined)
    days.push({ date: d, weekday, calendarDate: d, isInstructionalDay: !reason, ...(reason && { reason }), source: 'calendar' as const })
  }
  return days
}

describe('URL state', () => {
  it('keeps a valid state and drops what it cannot read', () => {
    expect(validateCalendarSearch({ school: 's1', view: 'schedule', date: '2083-03-32', layers: 'terms,events', event: 'block:1' })).toEqual({
      school: 's1',
      view: 'schedule',
      date: '2083-03-32',
      layers: 'events,terms',
      event: 'block:1',
    })
    expect(validateCalendarSearch({ view: 'quarter', date: '2083-08-31', layers: 'timetable' })).toEqual({
      school: undefined,
      view: undefined,
      date: undefined,
      layers: undefined,
      event: undefined,
    })
  })

  it('round-trips layers, with none for every layer off', () => {
    expect(parseLayers(formatLayers(['staff', 'events']))).toEqual(['events', 'staff'])
    expect(formatLayers([])).toBe('none')
    expect(parseLayers('none')).toEqual([])
    expect(validateCalendarSearch(validateCalendarSearch({ layers: 'none', date: '2083-08-16' }) as Record<string, unknown>)).toMatchObject({
      layers: 'none',
      date: '2083-08-16',
    })
  })
})

describe('who reaches the calendar', () => {
  it('sends parents to their portal calendar and keeps staff and students on the school calendar', () => {
    expect(portalCalendarPath(ROLES.Parent, SCHOOL)).toBe('/parent-portal/attendance')
    expect(portalCalendarPath(ROLES.Student, SCHOOL)).toBeNull()
    expect(portalCalendarPath(ROLES.Teacher, SCHOOL)).toBeNull()
    expect(portalCalendarPath(ROLES.TenantAdmin, SCHOOL)).toBeNull()
    const teacherAndParent = { ...ROLES.Teacher, schoolRoles: { [SCHOOL]: ['Teacher', 'Parent'] } } as UserIdentity
    expect(portalCalendarPath(teacherAndParent, SCHOOL)).toBeNull()
  })

  it('opens a shared link only for a school the viewer can see', () => {
    expect(canOpenSchool(ROLES.Principal, SCHOOL)).toBe(true)
    expect(canOpenSchool(ROLES.Principal, 'other-school')).toBe(false)
    expect(canOpenSchool(ROLES.Parent, SCHOOL)).toBe(false)
    expect(canOpenSchool(ROLES.TenantAdmin, 'other-school')).toBe(true)
  })
})

describe('layer permissions (six roles)', () => {
  const layersFor = (user: UserIdentity) =>
    permittedLayers((action, resource) => can(user, { action, resource, schoolId: SCHOOL }), isPortalOnly(user, SCHOOL))

  it.each([
    ['TenantAdmin', ['events', 'closures', 'terms', 'staff', 'fees', 'leave']],
    ['Principal', ['events', 'closures', 'terms', 'staff', 'fees', 'leave']],
    ['Teacher', ['events', 'closures', 'terms', 'staff', 'leave']],
    // The ledger is served under attendance:view, which accountants don't hold.
    ['Accountant', ['events', 'terms', 'staff']],
    // Parents and students are sent to the portal; terms are staff only.
    ['Parent', ['events', 'closures', 'staff']],
    ['Student', ['events', 'closures', 'staff']],
  ] as const)('%s sees %j', (role, expected) => {
    expect(layersFor(ROLES[role])).toEqual(expected)
  })

  it('never shows a layer the person cannot read, whatever the URL or storage says', () => {
    expect(visibleLayers(['closures', 'events'], null, ['events', 'terms'])).toEqual(['events'])
    expect(visibleLayers(null, ['terms'], ['events', 'terms'])).toEqual(['terms'])
    expect(visibleLayers(null, null, ['events', 'terms'])).toEqual(['events', 'terms'])
    expect(visibleLayers([], ['terms'], ['events', 'terms'])).toEqual([])
  })
})

describe('layer choices per person and school', () => {
  afterEach(() => window.localStorage.clear())

  it('stores and reads back by user and school', () => {
    writeStoredLayers('u1', SCHOOL, ['terms', 'events'])
    expect(window.localStorage.getItem(layerStorageKey('u1', SCHOOL))).toBe('["terms","events"]')
    expect(readStoredLayers('u1', SCHOOL)).toEqual(['events', 'terms'])
    expect(readStoredLayers('u1', 'other')).toBeNull()
    expect(readStoredLayers('u2', SCHOOL)).toBeNull()
    window.localStorage.setItem(layerStorageKey('u1', SCHOOL), '{oops')
    expect(readStoredLayers('u1', SCHOOL)).toBeNull()
  })
})

describe('v1 adapter', () => {
  it('reads a 32-day month: every day has a status and closed runs keep their reason', () => {
    expect(ASHADH).toEqual({ start: '2026-06-15', end: '2026-07-16' })
    const chunk = ledgerChunk({
      days: ledgerDays(ASHADH, { '2026-06-29': 'holiday', '2026-07-14': 'vacation', '2026-07-15': 'vacation', '2026-07-16': 'vacation' }),
      schoolWeek: [0, 1, 2, 3, 4, 5],
      instructionalDays: 23,
    })
    expect(Object.keys(chunk.days!)).toHaveLength(32)
    expect(chunk.days!['2026-07-16']).toEqual({ instructional: false, reason: 'vacation' })
    const runs = closureRuns(chunk.days!, new Set(), words)
    expect(runs).toEqual([
      { id: 'closed:2026-06-29', layer: 'closures', role: 'closure', title: 'Holiday', start: '2026-06-29', end: undefined },
      { id: 'closed:2026-07-14', layer: 'closures', role: 'closure', title: 'Vacation', start: '2026-07-14', end: '2026-07-16' },
    ])
  })

  it('names a closed run by its day name, else its reason (#873)', () => {
    const days = ledgerDays(ASHADH, { '2026-06-29': 'holiday', '2026-06-30': 'holiday' }).map((d) => (d.date === '2026-06-29' ? { ...d, name: 'Guru Purnima' } : d))
    const chunk = ledgerChunk({ days, schoolWeek: [0, 1, 2, 3, 4, 5], instructionalDays: 23 })
    expect(chunk.days!['2026-06-29']).toEqual({ instructional: false, reason: 'holiday', name: 'Guru Purnima' })
    expect(closureRuns(chunk.days!, new Set(), words).map((r) => [r.title, r.start, r.end])).toEqual([
      ['Guru Purnima', '2026-06-29', undefined],
      ['Holiday', '2026-06-30', undefined],
    ])
  })

  it('names a closed run by the block that covers it and sorts blocks into layers', () => {
    const blocks = [
      { blockId: 'b1', blockName: 'Summer vacation', blockDescriptor: 'school_vacation', startDate: '2026-07-14', endDate: '2026-07-20', childEventType: 'break' },
      { blockId: 'b2', blockName: 'Staff training', blockDescriptor: 'other', startDate: '2026-06-24', endDate: '2026-06-24', childEventType: 'teacher_only' },
      { blockId: 'b3', blockName: 'Sports week', blockDescriptor: 'other', startDate: '2026-06-22', endDate: '2026-06-25', childEventType: 'school_program' },
      { blockId: 'b4', blockName: 'Term 1 exams', blockDescriptor: 'exam_block', startDate: '2026-07-01', endDate: '2026-07-05', childEventType: 'exam_window' },
    ].map((b) => blockEvent(b as Parameters<typeof blockEvent>[0]))
    expect(blocks.map((b) => [b.layer, b.role])).toEqual([
      ['closures', 'closure'],
      ['staff', 'staff'],
      ['events', 'event'],
      ['terms', 'exam'],
    ])
    const ledger = ledgerChunk({ days: ledgerDays(ASHADH, { '2026-07-14': 'vacation', '2026-07-15': 'vacation', '2026-07-16': 'vacation' }), schoolWeek: [0, 1, 2, 3, 4, 5], instructionalDays: 24 })
    const terms = termsChunk(
      [{ termId: 't1', name: 'Term 1', startDate: '2026-04-14', endDate: '2026-07-31', examStartDate: '2026-07-01', examEndDate: '2026-07-05', gradesDueDate: '2026-07-10' }],
      words,
    )
    const view = mergeRange([ledger, { events: blocks }, terms], ASHADH, ['events', 'closures', 'terms', 'staff'], words)
    expect(view.events.map((e) => e.title)).toEqual(['Sports week', 'Staff training', 'Term 1 exams', 'Marks due · Term 1', 'Summer vacation'])
    expect(view.schoolDays).toBe(24)
    expect(termFor(view.terms, '2026-06-20', ASHADH)?.name).toBe('Term 1')

    const noClosures = mergeRange([ledger, { events: blocks }, terms], ASHADH, ['events'], words)
    expect(noClosures.events.map((e) => e.title)).toEqual(['Sports week'])
  })

  it('names the terms that cover the BS month shown, not the term today is in (#976 QA P1-6)', () => {
    const month = (m: number) => bsRange(2083, m)!
    // Term 1 Baishakh–Shrawan, Term 2 Bhadra to 15 Poush, Term 3 16 Poush to Falgun; Chaitra has none.
    const terms = [
      { id: 't3', name: 'Term 3', start: '2026-12-31', end: month(11).end },
      { id: 't1', name: 'Term 1', start: month(1).start, end: month(4).end },
      { id: 't2', name: 'Term 2', start: month(5).start, end: '2026-12-30' },
    ]
    const names = (m: number) => termsIn(terms, month(m)).map((t) => t.name)
    expect(names(5)).toEqual(['Term 2']) // Bhadra
    expect(names(9)).toEqual(['Term 2', 'Term 3']) // Poush spans the change
    expect(names(10)).toEqual(['Term 3']) // Magh
    expect(names(12)).toEqual([]) // Chaitra
  })

  it('keeps the term a band and names its exam week as its own row, never as the term (S5-03, L-20)', () => {
    const chunk = termsChunk(
      [
        { termId: 't3', name: 'Third term', startDate: '2026-10-18', endDate: '2027-01-14', examStartDate: '2026-12-26', examEndDate: '2027-01-01' },
        { termId: 't4', name: 'Fourth term', startDate: '2027-01-15', endDate: '2027-04-13' },
      ],
      words,
    )
    expect(chunk.terms).toEqual([
      { id: 't3', name: 'Third term', start: '2026-10-18', end: '2027-01-14' },
      { id: 't4', name: 'Fourth term', start: '2027-01-15', end: '2027-04-13' },
    ])
    expect(chunk.events).toEqual([
      { id: 'term:t3:exams', layer: 'terms', role: 'exam', title: 'Exam week · Third term', start: '2026-12-26', end: '2027-01-01' },
    ])
    expect(chunk.events.some((e) => e.title === 'Third term')).toBe(false)
  })

  it('shows an exam once when the term block and the exam carry one name over spans that meet', () => {
    const block = { id: 'blk:1', layer: 'terms' as const, role: 'exam' as const, title: 'Third Terminal exams', start: '2026-12-26', end: '2027-01-01' }
    const exam = { id: 'exam:e1', layer: 'terms' as const, role: 'exam' as const, title: 'Third Terminal', start: '2026-12-28', end: '2026-12-31' }
    const other = { id: 'exam:e2', layer: 'terms' as const, role: 'exam' as const, title: 'Unit test', start: '2026-12-28' }
    const view = mergeRange([{ events: [block, exam, other] }], { start: '2026-12-01', end: '2027-01-31' }, ['terms'], { closed: () => 'Closed' })
    expect(view.events.map((e) => e.title)).toEqual(['Third Terminal exams', 'Unit test'])
    expect(view.events[0]).toMatchObject({ start: '2026-12-26', end: '2027-01-01' })
  })

  it('reads the ledger with its blocks for closures, and blocks alone without them (#873)', async () => {
    const source = createV1Source(words, 'en')
    const all = source.reads(SCHOOL, ASHADH, ['events', 'closures', 'terms', 'staff'])
    expect(all.map((r) => r.key[2])).toEqual(['ledger', 'terms'])
    expect(all.every((r) => r.key.includes(SCHOOL))).toBe(true)
    expect(all[0].key).toContain(`${SCHOOL}|2026-06-15..2026-07-16`)
    expect(source.reads(SCHOOL, ASHADH, ['events']).map((r) => r.key[2])).toEqual(['blocks'])
    expect(source.reads(SCHOOL, ASHADH, [])).toEqual([])

    const block = { blockId: 'b1', blockName: 'Staff training', blockDescriptor: 'other', startDate: '2026-06-24', endDate: '2026-06-24', childEventType: 'teacher_only' }
    apiGet.mockClear()
    apiGet.mockResolvedValueOnce({ days: [], schoolWeek: [0, 1, 2, 3, 4, 5], instructionalDays: 0, blocks: [block] })
    const chunk = await all[0].fetch()
    expect(apiGet).toHaveBeenCalledTimes(1)
    expect(apiGet).toHaveBeenLastCalledWith('/academics/attendance/school-calendar', { schoolId: SCHOOL, from: ASHADH.start, to: ASHADH.end, include: 'blocks,exams,fees,leave' }, { signal: undefined })
    expect(chunk.events?.map((e) => [e.title, e.layer])).toEqual([['Staff training', 'staff']])

    // An older server answers without blocks: they are read on their own.
    apiGet.mockResolvedValueOnce({ days: [], schoolWeek: [0, 1, 2, 3, 4, 5], instructionalDays: 0 })
    apiGet.mockResolvedValueOnce({ items: [block], hasMore: false })
    const older = await all[0].fetch()
    expect(apiGet).toHaveBeenLastCalledWith('/calendar-blocks', expect.objectContaining({ schoolId: SCHOOL, from: ASHADH.start, to: ASHADH.end }), { signal: undefined })
    expect(older.events).toHaveLength(1)

    apiGet.mockRejectedValueOnce({ response: { status: 404, data: { errorCode: 'NO_CURRENT_AY' } } })
    await expect(all[1].fetch()).resolves.toEqual({ terms: [], events: [] })
  })

  it('gives the year ledger alone under the same key Year reads it with (one ledger read per year)', () => {
    const source = createV1Source(words, 'en')
    const year = { start: '2026-04-14', end: '2027-04-14' }
    const ledger = source.ledger(SCHOOL, year)
    expect(ledger.key).toEqual(source.reads(SCHOOL, year, ['closures', 'events'])[0].key)
    expect(ledger.key).toContain(`${SCHOOL}|2026-04-14..2027-04-14`)
    expect(source.reads(SCHOOL, year, ['closures', 'events', 'terms', 'staff']).filter((r) => r.key[2] === 'ledger')).toHaveLength(1)
  })

  it('moves across the BS year end', () => {
    expect(shiftMonth({ year: 2083, month: 12 }, 1)).toEqual({ year: 2084, month: 1 })
    expect(shiftMonth({ year: 2083, month: 1 }, -1)).toEqual({ year: 2082, month: 12 })
  })
})

describe('merged calendar layers (R4B-9)', () => {
  it('reads exams onto terms, fee due dates and leave days; a null layer is unavailable, an absent one is not shown', () => {
    const chunk = mergedChunk(
      {
        exams: [{ examId: 'x1', examName: 'First terminal', examType: 'terminal', status: 'scheduled', termId: 't1', startDate: '2026-07-01', endDate: '2026-07-05' }],
        fees: [{ date: '2026-07-10', feeStructureId: 'f1', name: 'Tuition', feeType: 'tuition', frequency: 'monthly' }],
        leave: [{ date: '2026-07-02', count: 2, staff: [{ staffId: 's1', staffName: 'Asha' }, { staffId: 's2', staffName: 'Bikash' }] }, { date: '2026-07-03', count: 1 }, { date: '2026-07-04', count: 0 }],
      },
      words,
    )
    expect(chunk.events).toEqual([
      { id: 'exam:x1', layer: 'terms', role: 'exam', title: 'First terminal', start: '2026-07-01', end: '2026-07-05' },
      { id: 'fee:f1:2026-07-10', layer: 'fees', role: 'fee', title: 'Tuition', start: '2026-07-10' },
      { id: 'leave:2026-07-02', layer: 'leave', role: 'leave', title: 'On leave: Asha, Bikash', start: '2026-07-02' },
      { id: 'leave:2026-07-03', layer: 'leave', role: 'leave', title: '1 on leave', start: '2026-07-03' },
    ])
    expect(chunk.unavailable).toBeUndefined()
    expect(mergedChunk({ fees: null, leave: [] }, words)).toEqual({ events: [], unavailable: ['fees'] })
  })

  it('names a shown layer the server could not read, and drops one not shown', () => {
    const range = { start: '2026-07-01', end: '2026-07-31' }
    expect(mergeRange([{ unavailable: ['fees', 'leave'] }], range, ['events', 'fees'], words).unavailable).toEqual(['fees'])
  })
})
