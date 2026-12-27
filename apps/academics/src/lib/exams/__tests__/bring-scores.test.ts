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
    expect(matchColumns(SHEET[head]!, PARTS)).toEqual({ name: 0, number: 1, parts: { theory: 2, practical: 3 }, twice: [] })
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
    expect(qs.map((q) => q.id)).toEqual(['absent', 'over:practical', 'differ:e4/theory/52/57', 'stranger:7'])
    expect(qs.find((q) => q.kind === 'differ')!.changes).toEqual([{ id: 'e4', saved: '52', sheet: '57', part: 'theory' }])
    const none = sheetOutcome(rows, PARTS, qs, {})
    expect(none.left).toBe(4)
    expect(Object.keys(none.edits)).toEqual(['e1'])
    const all = sheetOutcome(rows, PARTS, qs, { absent: 'skip', 'over:practical': 'use', 'differ:e4/theory/52/57': 'use', 'stranger:7': 'skip' })
    expect(all.left).toBe(0)
    expect(all.edits).toEqual({ e1: { components: { theory: '60', practical: '20' } }, e4: { components: { theory: '57', practical: '21' } } })
  })

  it("keeping what's saved holds the changed rows back", () => {
    const rows = readRows(SHEET, 1, matchColumns(SHEET[1]!, PARTS), STUDENTS)
    const qs = sheetQuestions(rows, PARTS, new Map([['e4', { components: { theory: '52', practical: '21' } }]]))
    expect(Object.keys(sheetOutcome(rows, PARTS, qs, { [qs.find((q) => q.kind === 'differ')!.id]: 'skip' }).edits)).toEqual(['e1'])
  })

  it("writes this class's sheet with a column per part", () => {
    expect(classSheetCsv(STUDENTS.slice(0, 1), PARTS, { name: 'Name', number: 'Exam no.' })).toBe('Name,Exam no.,Theory (75),Practical (25)\r\nAva Brooks,1001,,\r\n')
  })
})

const read = (sheet: string[][], saved = new Map()) => {
  const head = headingRow(sheet, PARTS)
  const rows = readRows(sheet, head, matchColumns(sheet[head]!, PARTS), STUDENTS)
  const qs = sheetQuestions(rows, PARTS, saved)
  return { rows, qs, out: (answers: Record<string, 'use' | 'skip'> = {}) => sheetOutcome(rows, PARTS, qs, answers, saved) }
}

describe('a wrong column', () => {
  it('reads the class sheet it wrote itself, full marks in the headings', () => {
    const csv = classSheetCsv(STUDENTS, PARTS, { name: 'Name', number: 'Exam no.' }).trim().split('\r\n').map((line) => line.split(','))
    expect(matchColumns(csv[0]!, PARTS)).toEqual({ name: 0, number: 1, parts: { theory: 2, practical: 3 }, twice: [] })
  })

  it('does not take a column made for other full marks', () => {
    expect(headingRow([['Name', 'Theory (50)', 'Practical (25)']], PARTS)).toBe(-1)
  })

  it('guesses nothing when two columns fit one part', () => {
    const found = matchColumns(['Name', 'Marks', 'Total'], [{ code: 'whole', label: 'Score', full: 100, pass: 60 }])
    expect(found.parts).toEqual({})
    expect(found.twice).toEqual([{ part: 'whole', columns: ['Marks', 'Total'] }])
  })

  it('does not use two letters that two parts share', () => {
    const parts: ScorePart[] = [{ code: 'practical', label: 'Practical', full: 25, pass: 10 }, { code: 'project', label: 'Project', full: 25, pass: 10 }]
    expect(matchColumns(['Name', 'PR', 'Project'], parts).parts).toEqual({ project: 2 })
  })
})

describe('a score that cannot be one', () => {
  it('holds back a score above the maximum, and says text apart from it', () => {
    const { qs, out } = read([['Name', 'Theory', 'Practical'], ['Ava Brooks', '76', '20'], ['Liam Carter', 'n/a', '20'], ['Mia Diaz', '-4', '20']])
    expect(qs.map((q) => [q.id, q.ids])).toEqual([['over:theory', ['e1']], ['notScore:theory', ['e2', 'e3']]])
    expect(out({ 'over:theory': 'use', 'notScore:theory': 'use' }).edits).toEqual({})
  })

  it('reads the number a cell holds, not the rounded one it shows', () => {
    const shown = [['Name', 'Theory', 'Practical'], ['Ava Brooks', '57', '20']]
    const held = [['Name', 'Theory', 'Practical'], ['Ava Brooks', 57.25, 20]]
    const rows = readRows(shown, 0, matchColumns(shown[0]!, PARTS), STUDENTS, held)
    expect(sheetQuestions(rows, PARTS, new Map()).map((q) => q.id)).toEqual(['half:theory'])
  })

  it('names a row with a score missing as left out', () => {
    const { out } = read([['Name', 'Theory', 'Practical'], ['Ava Brooks', '60', '']])
    expect(out()).toMatchObject({ edits: {}, blank: ['e1'] })
  })
})

describe('a student who is not who the row says', () => {
  it('asks when the exam number is one student and the name another, and adds nothing until told', () => {
    const { qs, out } = read([['Name', 'Exam no.', 'Theory', 'Practical'], ['Ava Brooks', '1002', '60', '20']])
    expect(qs.map((q) => q.id)).toEqual(['mismatch:2'])
    expect(out().edits).toEqual({})
    expect(out({ 'mismatch:2': 'skip' }).edits).toEqual({})
    expect(Object.keys(out({ 'mismatch:2': 'use' }).edits)).toEqual(['e2'])
  })

  it('asks when a name matches but the number is not theirs', () => {
    const { qs } = read([['Name', 'Exam no.', 'Theory', 'Practical'], ['Ava Brooks', '7777', '60', '20']])
    expect(qs.map((q) => q.id)).toEqual(['mismatch:2'])
  })

  it('shows what a mismatched row would replace before it can', () => {
    const { qs, out } = read([['Name', 'Exam no.', 'Theory', 'Practical'], ['Ava Brooks', '1002', '60', '20']], new Map([['e2', { components: { theory: '40', practical: '20' } }]]))
    expect(qs.map((q) => q.kind)).toEqual(['mismatch', 'differ'])
    expect(out({ 'mismatch:2': 'use' }).edits).toEqual({})
  })

  it('takes the same name written the other way round', () => {
    const { qs, rows } = read([['Name', 'Exam no.', 'Theory', 'Practical'], ['Brooks, Ava', '1001', '60', '20']])
    expect(qs).toEqual([])
    expect(rows[0]!.enrollmentId).toBe('e1')
  })

  it('keeps names in any script apart', () => {
    const students = [{ enrollmentId: 'n1', name: 'सीता राई' }]
    const rows = readRows([['Name', 'Theory', 'Practical'], ['राम थापा', '50', '20']], 0, { name: 0, number: null, parts: { theory: 1, practical: 2 }, twice: [] }, students)
    expect(rows[0]!.enrollmentId).toBeNull()
  })

  it('asks when one student is on two rows with different scores', () => {
    const { qs, out } = read([['Name', 'Theory', 'Practical'], ['Ava Brooks', '60', '20'], ['Ava Brooks', '65', '20']])
    expect(qs.map((q) => q.id)).toEqual(['repeated:e1'])
    expect(out({ 'repeated:e1': 'use' }).edits).toEqual({})
  })
})

describe('the same file twice', () => {
  const sheet = [['Name', 'Theory', 'Practical'], ['Ava Brooks', '60', '20']]

  it('has nothing to write the second time', () => {
    const { qs, out } = read(sheet, new Map([['e1', { components: { theory: '60.0', practical: '20' } }]]))
    expect(qs).toEqual([])
    expect(out()).toMatchObject({ edits: {}, same: 1 })
  })

  it('asks before putting a score on a student marked not taking', () => {
    const { qs, out } = read(sheet, new Map([['e1', { notTaking: true }]]))
    expect(qs[0]!.changes).toEqual([{ id: 'e1', saved: null, sheet: '60 + 20', part: '' }])
    expect(out().edits).toEqual({})
  })

  it('asks again when what would be replaced is different from what was answered', () => {
    const first = read(sheet, new Map([['e1', { components: { theory: '50', practical: '20' } }]])).qs[0]!.id
    const later = read(sheet, new Map([['e1', { components: { theory: '55', practical: '20' } }]]))
    expect(later.out({ [first]: 'use' })).toMatchObject({ edits: {}, left: 1 })
  })
})
