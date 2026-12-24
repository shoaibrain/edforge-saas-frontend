import { describe, expect, it } from 'vitest'
import { classSheetCsv, headingRow, matchColumns, readRows, sheetOutcome, sheetQuestions } from '../bring-scores'
import type { ScorePart } from '../enter-scores'

const PARTS: ScorePart[] = [
  { code: 'theory', label: 'Theory', full: 75, pass: 45 },
  { code: 'practical', label: 'Practical', full: 25, pass: 15 },
]
const STUDENTS = [
  { enrollmentId: 'e1', name: 'Ava Brooks', number: '1001' },
  { enrollmentId: 'e2', name: 'Liam Carter', number: '1002' },
  { enrollmentId: 'e3', name: 'Mia Diaz', number: '1003' },
  { enrollmentId: 'e4', name: 'Noah Evans', number: '1004' },
]
const SHEET = [
  ['Science 10 A, Unit test 2'],
  ['Name', 'Exam no.', 'TH', 'PR'],
  ['Ava Brooks', '1001', '60', '20'],
  ['Liam Carter', '1002', 'AB', 'ab'],
  ['mia diaz', '', '70', '28'],
  ['Noah Evans', '1004', '57', '21'],
  ['Owen Price', '0911', '50', '20'],
]

describe('bring scores from a spreadsheet', () => {
  it('finds the heading under a title and matches TH and PR to the parts', () => {
    const head = headingRow(SHEET, PARTS)
    expect(head).toBe(1)
    expect(matchColumns(SHEET[head]!, PARTS)).toEqual({ name: 0, number: 1, parts: { theory: 2, practical: 3 } })
  })

  it('matches by number, then by the same name; a stranger stays unmatched', () => {
    const rows = readRows(SHEET, 1, matchColumns(SHEET[1]!, PARTS), STUDENTS)
    expect(rows.map((r) => r.enrollmentId)).toEqual(['e1', 'e2', 'e3', 'e4', null])
    expect(rows[0]!.line).toBe(3)
  })

  it('asks each doubt once for every row it covers, and an impossible score never goes in', () => {
    const rows = readRows(SHEET, 1, matchColumns(SHEET[1]!, PARTS), STUDENTS)
    const saved = new Map([['e4', { components: { theory: '52', practical: '21' } }]])
    const qs = sheetQuestions(rows, PARTS, saved)
    expect(qs.map((q) => q.id)).toEqual(['absent', 'over:practical', 'differ', 'stranger:7'])
    expect(qs.find((q) => q.kind === 'differ')!.changes).toEqual([{ id: 'e4', saved: '52', sheet: '57' }])
    const none = sheetOutcome(rows, PARTS, qs, {})
    expect(none.left).toBe(4)
    expect(Object.keys(none.edits)).toEqual(['e1'])
    const all = sheetOutcome(rows, PARTS, qs, { absent: 'skip', 'over:practical': 'use', differ: 'use', 'stranger:7': 'skip' })
    expect(all.left).toBe(0)
    expect(all.edits).toEqual({ e1: { components: { theory: '60', practical: '20' } }, e4: { components: { theory: '57', practical: '21' } } })
  })

  it("keeping what's saved holds the changed rows back", () => {
    const rows = readRows(SHEET, 1, matchColumns(SHEET[1]!, PARTS), STUDENTS)
    const qs = sheetQuestions(rows, PARTS, new Map([['e4', { components: { theory: '52', practical: '21' } }]]))
    expect(Object.keys(sheetOutcome(rows, PARTS, qs, { differ: 'skip' }).edits)).toEqual(['e1'])
  })

  it("writes this class's sheet with a column per part", () => {
    expect(classSheetCsv(STUDENTS.slice(0, 1), PARTS, { name: 'Name', number: 'Exam no.' })).toBe('Name,Exam no.,Theory (75),Practical (25)\r\nAva Brooks,1001,,\r\n')
  })
})
