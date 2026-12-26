import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import type { MarkRow } from './progress'
import {
  applyBulk,
  bulkLines,
  changedRecords,
  clearedOnServer,
  draftChanged,
  draftError,
  draftFromCell,
  entryChanged,
  byRoll,
  filterRoll,
  rollMatches,
  rollRefusalText,
  finalizeSummary,
  marksStats,
  needsReason,
  parsePaste,
  rollConflicts,
  rollCounts,
  setStatus,
  sortRoll,
  typeMark,
  type RollEntry,
  type RollServerRecord,
} from './progress-steps'

const students = [
  { studentId: 'a', name: 'Abby Kent', number: 'S-041' },
  { studentId: 'b', name: 'Ben Garner', number: 'S-174' },
  { studentId: 'c', name: 'Cole Garner', number: 'S-169' },
]
const e = (status: RollEntry['status'], reason = '', note = ''): RollEntry => ({ status, reason, note })

describe('roll call', () => {
  it('counts, flags missing reasons and filters', () => {
    const entries = { a: e('present'), b: e('absent'), c: e(null) }
    expect(rollCounts(['a', 'b', 'c'], entries)).toMatchObject({ present: 1, absent: 1, unmarked: 1, needReason: 0 })
    // Remote counts as present (and is told apart); excused is counted apart from absent (R4-1).
    expect(rollCounts(['a', 'b', 'c'], { a: e('remote'), b: e('excused', 'medical'), c: e('present') })).toMatchObject({ present: 2, remote: 1, excused: 1, absent: 0 })
    expect(needsReason(e('excused', 'medical'))).toBe(false)
    expect(needsReason(e('excused'))).toBe(true)
    expect(needsReason(e('absent'))).toBe(false)
    expect(filterRoll(students, entries, { chip: 'unmarked' }).map((s) => s.studentId)).toEqual(['c'])
    expect(filterRoll(students, entries, { chip: 'absentTardy' }).map((s) => s.studentId)).toEqual(['b'])
    expect(filterRoll(students, entries, { search: 's-1' }).map((s) => s.studentId)).toEqual(['b', 'c'])
    expect(sortRoll(students, entries, 'unmarked')[0].studentId).toBe('c')
  })

  it('marks only the students shown, a row another class marked included (edforge#1748)', () => {
    const next = applyBulk({ a: e('absent', 'medical') }, ['a', 'b'], 'present', new Set(['b']))
    expect(next.a).toEqual(e('present'))
    expect(next.b).toEqual(e('present'))
    expect(applyBulk({}, ['c'], 'present', new Set(['b'])).c).toEqual(e('present'))
    expect(applyBulk({}, ['b'], 'late', new Set(['b'])).b?.status).toBe('late')
    expect(applyBulk({ a: e('present') }, ['a'], null, new Set()).a).toEqual(e(null))
  })

  it('keeps a reason only for statuses that take one', () => {
    expect(setStatus(e('absent', 'medical'), 'excused')).toEqual(e('excused', 'medical'))
    expect(setStatus(e('absent', 'medical'), 'present')).toEqual(e('present'))
  })

  it('sends only marked rows that differ from the server', () => {
    const server = new Map<string, RollServerRecord>([['a', { studentId: 'a', status: 'present' }], ['b', { studentId: 'b', status: 'absent', excuseReason: 'medical' }]])
    const entries = { a: e('present'), b: e('late'), c: e('absent', 'other', ' sick ') }
    expect(entryChanged(entries.a, server.get('a'))).toBe(false)
    expect(changedRecords(['a', 'b', 'c'], entries, server)).toEqual([
      { studentId: 'b', status: 'late', notes: undefined, excuseReason: undefined },
      { studentId: 'c', status: 'absent', notes: 'sick', excuseReason: 'other' },
    ])
    expect(clearedOnServer(['a', 'b'], { a: e(null), b: e('late') }, server)).toEqual(['a'])
  })

  it('finds changes someone else saved meanwhile', () => {
    const loaded = new Map<string, RollServerRecord>([['a', { studentId: 'a', status: 'present' }]])
    const latest = new Map<string, RollServerRecord>([['a', { studentId: 'a', status: 'absent' }], ['b', { studentId: 'b', status: 'present' }]])
    expect(rollConflicts(loaded, latest, ['a', 'c'])).toEqual(['a'])
  })
})

describe('one roll search and sort on both layouts (S3-06, W2-C2)', () => {
  const roll = [
    { studentId: 'a', name: 'Sita Reed', number: 'S-10', roll: '10' },
    { studentId: 'b', name: 'Hari KC', number: 'S-2', roll: '2' },
    { studentId: 'c', name: 'Asha Lama', number: 'S-1', roll: null },
    { studentId: 'd', name: 'Bina Tate', number: 'S-21' },
  ]
  const none = {}

  it('matches a name, a classroom roll or a student ID, ignoring case', () => {
    expect(filterRoll(roll, none, { search: 'sita' }).map((s) => s.studentId)).toEqual(['a'])
    expect(filterRoll(roll, none, { search: '10' }).map((s) => s.studentId)).toEqual(['a'])
    expect(filterRoll(roll, none, { search: 's-2' }).map((s) => s.studentId)).toEqual(['b', 'd'])
    expect(rollMatches(roll[2], '  ')).toBe(true)
  })

  it('orders by roll, 2 before 10, the unnumbered after by name; student IDs sort as numbers too', () => {
    expect(sortRoll(roll, none, 'roll').map((s) => s.studentId)).toEqual(['b', 'a', 'c', 'd'])
    expect([...roll].sort(byRoll).map((s) => s.studentId)).toEqual(['b', 'a', 'c', 'd'])
    expect(sortRoll(roll, none, 'number').map((s) => s.number)).toEqual(['S-1', 'S-2', 'S-10', 'S-21'])
  })
})

describe('marks draft', () => {
  it('reads cells, types marks and refuses ones above the maximum', () => {
    expect(draftFromCell({ kind: 'mark', earned: 18, possible: 20, below: false })).toEqual({ value: '18', status: 'marked' })
    expect(draftFromCell({ kind: 'missing', possible: 20 })).toEqual({ value: '', status: 'missing' })
    expect(typeMark('')).toEqual({ value: '', status: 'blank' })
    expect(draftError(typeMark('22'), 20)).toBe('over')
    expect(draftError(typeMark('x'), 20)).toBe('nan')
    expect(draftError({ value: '', status: 'missing' }, 20)).toBeNull()
    expect(draftChanged(typeMark('18'), { kind: 'mark', earned: 18, possible: 20, below: false })).toBe(false)
    expect(draftChanged({ value: '', status: 'excused' }, undefined)).toBe(true)
  })

  it('counts Missing as zero and leaves Blank and Excused out of the stats', () => {
    const s = marksStats([typeMark('20'), typeMark('10'), { value: '', status: 'missing' }, typeMark(''), { value: '', status: 'excused' }, typeMark('25')], 20, 35)
    expect(s).toEqual({ counted: 3, average: 10, median: 10, high: 20, low: 0, below: 1 })
  })

  it('previews a paste by student ID, then exact name', () => {
    const p = parsePaste('Student\tMark\nS-041\t18\nBen Garner, 25\nNobody\t5\n\n', students, 20)
    expect(p.matched).toEqual([{ studentId: 'a', name: 'Abby Kent', value: 18 }])
    expect(p.over).toEqual([{ name: 'Ben Garner', value: 25 }])
    expect(p.unmatched).toEqual(['Nobody'])
  })

  it('saves changed rows, clears with a blank line, and creates an empty column', () => {
    const original = { a: { kind: 'mark' as const, earned: 18, possible: 20, below: false }, b: undefined, c: undefined }
    const drafts = { a: typeMark(''), b: { value: '', status: 'missing' as const }, c: typeMark('') }
    expect(bulkLines(students, drafts, original, false)).toEqual([
      { studentId: 'a', studentName: 'Abby Kent' },
      { studentId: 'b', studentName: 'Ben Garner', isMissing: true },
    ])
    const none = { a: typeMark(''), b: typeMark(''), c: typeMark('') }
    expect(bulkLines(students, none, { a: undefined, b: undefined, c: undefined }, true)).toHaveLength(3)
    expect(bulkLines(students, none, { a: undefined, b: undefined, c: undefined }, false)).toHaveLength(0)
  })
})

describe('finalizeSummary', () => {
  const row = (id: string, over: Partial<MarkRow>): MarkRow => ({ studentId: id, name: id, number: '', cells: {}, term: { percent: 80, letter: 'A' }, belowPass: false, blanks: 0, isFinal: false, left: false, ...over })
  it('splits ready, no marks and already final; names blanks among the ready', () => {
    const s = finalizeSummary([row('a', {}), row('b', { blanks: 1, belowPass: true }), row('c', { term: null }), row('d', { isFinal: true }), row('e', { left: true })])
    expect(s.ready.map((r) => r.studentId)).toEqual(['a', 'b'])
    expect(s.noMarks.map((r) => r.studentId)).toEqual(['c'])
    expect(s.alreadyFinal.map((r) => r.studentId)).toEqual(['d'])
    expect(s.withBlanks.map((r) => r.studentId)).toEqual(['b'])
    expect(s.below).toBe(1)
  })
})

describe('rollRefusalText: our words for a refused roll call, never the server message', () => {
  const i18n = initI18n()
  const t = (key: string, options?: Record<string, unknown>) => String(i18n.t(`academics:${key}`, options))
  const refused = (status: number, code?: string, message = 'Same mutationId, different marks') => ({ response: { status, data: { statusCode: status, code, message } } })

  beforeAll(async () => {
    await i18n.changeLanguage('en')
  })
  afterAll(async () => {
    await i18n.changeLanguage('en')
  })

  it.each([
    [refused(409, 'IDEMPOTENCY_CONFLICT'), 'Not saved: these marks changed after they were first sent. Save again.'],
    [refused(409, 'ATTENDANCE_VERSION_CONFLICT'), 'Not saved: someone changed this attendance after you opened it. Check it and save again.'],
    [refused(409, 'SECTION_CLOSED'), 'Not saved: this classroom is closed. Reopen it to make changes.'],
    [refused(409, 'SECTION_DELETED'), 'Not saved: this classroom is no longer there.'],
    [refused(409, 'ATTENDANCE_CONTENDED'), 'Not saved: other saves for these students landed at the same time. Save again.'],
    [refused(503, 'ATTENDANCE_POLICY_UNAVAILABLE'), "Not saved: the school's attendance rules couldn't be read. Try again in a moment."],
    [refused(403), "Not saved: you can't take attendance for this classroom."],
    [refused(404), 'Not saved: this classroom is no longer there.'],
    [refused(400, 'VALIDATION_ERROR'), "Not saved: some marks weren't accepted. Check them and save again."],
    [refused(409, 'SOMETHING_NEW'), 'Not saved. Try again.'],
    [refused(400, 'DATE_NOT_INSTRUCTIONAL'), "No attendance that day: it isn't a school day."],
  ])('%#', (error, text) => {
    expect(rollRefusalText(error, t)).toBe(text)
    expect(rollRefusalText(error, t)).not.toContain('mutationId')
  })

  it('says it in Nepali', async () => {
    await i18n.changeLanguage('ne')
    expect(rollRefusalText(refused(409, 'IDEMPOTENCY_CONFLICT'), t)).toBe('सुरक्षित भएन: यी हाजिरी पहिलो पटक पठाएपछि बदलिए। फेरि सुरक्षित गर्नुहोस्।')
    expect(rollRefusalText(refused(500), t)).toBe('सुरक्षित भएन। फेरि प्रयास गर्नुहोस्।')
  })
})
