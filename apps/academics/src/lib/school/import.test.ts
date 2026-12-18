import { describe, expect, it } from 'vitest'
import {
  DATES_QUESTION,
  LEAVE,
  checkCounts,
  classQuestionId,
  dupQuestionId,
  fileRows,
  fixProblem,
  genderQuestionId,
  guessMatches,
  latinDigits,
  leftOutCsv,
  mappingColumns,
  mappingSource,
  missingRequired,
  outcomesByRow,
  placements,
  questionsOf,
  readClass,
  readDate,
  readGender,
  readGrade,
  rowsToFix,
  sameColumns,
  savedMatches,
  sentRows,
  setColumnField,
  staffColumns,
  templateCsv,
  undoSummary,
  unreachedRows,
  unsavedRows,
  type ImportClass,
  type ReadContext,
} from './import'
import type { ImportMapping, ImportRowResult } from '../../types/wave1'

const grades = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
const classes: ImportClass[] = [
  { sectionId: 's7a', grade: '7', sectionName: 'A', letter: 'A' },
  { sectionId: 's7b', grade: '7', sectionName: 'B', letter: 'B' },
  { sectionId: 's9', grade: '9', sectionName: 'A', letter: '' },
]
const ctx: ReadContext = { grades, classes, today: '2026-12-18' }
const plan = { answers: {}, edits: {}, leftOut: new Set<number>() }

const headers = ['Student Name', 'DOB', 'Gender', 'Class', 'Parent Mobile', 'Remarks']
const m = guessMatches(headers, { fullName: 'Name' })

const result = (row: number, outcome: ImportRowResult['outcome'], ...codes: string[]): ImportRowResult =>
  ({ row, outcome, reasons: codes.map((code) => ({ code, message: `${code} message` })) }) as ImportRowResult

describe('matching columns', () => {
  it('guesses by heading and leaves unknown columns out', () => {
    expect(m.fullName).toBe(0)
    expect(m.dateOfBirth).toBe(1)
    expect(m.gender).toBe(2)
    expect(m.gradeLevel).toBe(3)
    expect(m.guardianPhone).toBe(4)
    expect(missingRequired(m)).toEqual([])
  })
  it('names what is missing, and moves a field from one column to another', () => {
    const none = setColumnField(m, 1, null)
    expect(missingRequired(none)).toEqual(['dateOfBirth'])
    const moved = setColumnField(m, 5, 'dateOfBirth')
    expect([moved.dateOfBirth, missingRequired(moved)]).toEqual([5, []])
  })
  it('finds a saved mapping whose columns are all in the file, and saves by heading', () => {
    const saved: ImportMapping = { source: 'x', columns: { fullName: 'Student Name', dateOfBirth: 'DOB', gradeLevel: 'Class', gender: 'Gender' }, updatedBy: 'u', updatedAt: '2026-12-16T00:00:00Z' }
    const other: ImportMapping = { ...saved, columns: { fullName: 'Pupil' } }
    expect(sameColumns(headers, [other, saved])).toBe(saved)
    const back = savedMatches(headers, saved.columns)
    expect([back.fullName, back.dateOfBirth, back.guardianPhone]).toEqual([0, 1, 4])
    expect(mappingColumns(headers, m)).toMatchObject({ fullName: 'Student Name', dateOfBirth: 'DOB' })
    expect(mappingSource(headers)).toBe(mappingSource([...headers]))
  })
  it('spots a staff list', () => {
    const staff = ['Name', 'Designation', 'Date of joining', 'PAN']
    expect(staffColumns(staff, guessMatches(staff))).toEqual(['Designation', 'Date of joining', 'PAN'])
    expect(staffColumns(headers, m)).toBeNull()
  })
})

describe('reading cells', () => {
  it('reads Devanagari digits and Nepali words', () => {
    expect(latinDigits('२०७१/०४/१२')).toBe('2071/04/12')
    expect(readGender('छात्रा')).toBe('female')
    expect(readGender('M')).toBe('male')
    expect(readGender('?')).toBeNull()
  })
  it('reads grades and classes', () => {
    expect(readGrade('Class 7', grades)).toBe('7')
    expect(readGrade('कक्षा ९', grades)).toBe('9')
    expect(readClass('7 B', '', grades, classes)).toEqual({ grade: '7', section: 'B' })
    expect(readClass('7C', '', grades, classes)).toEqual({ grade: '7', section: 'C' })
    expect(readClass('9', '', grades, classes)).toEqual({ grade: '9', section: 'A' })
    expect(readClass('7', 'A', grades, classes)).toEqual({ grade: '7', section: 'A' })
  })
  it('reads BS birthdays with the real month lengths, AD when answered, and Excel serials', () => {
    expect(readDate('2071/04/12', null, 'bs', ctx.today)).toEqual({ iso: '2014-07-28', bs: true, problem: null })
    expect(readDate('2071/13/02', null, 'bs', ctx.today).problem).toEqual({ key: 'month', month: 13 })
    expect(readDate('2071/04/33', null, 'bs', ctx.today).problem).toMatchObject({ key: 'day' })
    expect(readDate('2015-08-28', null, 'bs', ctx.today)).toEqual({ iso: '2015-08-28', bs: false, problem: null })
    expect(readDate('', 42244, 'bs', ctx.today).iso).toBe('2015-08-28')
    expect(readDate('2090/01/01', null, 'bs', ctx.today).problem).toEqual({ key: 'future' })
    expect(readDate('28/08/2015', null, 'bs', ctx.today).problem).toEqual({ key: 'format' })
  })
})

const cells = [
  ['Aayusha Rai', '2071/04/12', 'F', '7 A', '9841000001', 'Bus'],
  ['', '', '', '', '', ''],
  ['Bibek Thapa', '2071/13/02', 'M', '7C', '9841000002', ''],
  ['Kiran Yadav', '2072/01/05', 'Boy', '7 B', '9841000003', ''],
  ['Kiran Yadav', '2072/01/05', 'Boy', '7 B', '9841000004', ''],
  ['Anjali', '2072/01/05', 'X', '9', '', ''],
]

describe('the rows sent, the questions and the rows to fix', () => {
  const rows = fileRows({ headers, cells }, m)
  it('drops empty rows and numbers rows as the sheet shows them', () => {
    expect(rows.map((r) => r.row)).toEqual([2, 4, 5, 6, 7])
  })
  const sent = sentRows(rows, ctx, plan)
  it('builds the body the server takes', () => {
    expect(sent[0].body).toEqual({ firstName: 'Aayusha', lastName: 'Rai', birthDate: '2014-07-28', gender: 'female', gradeLevel: '7', section: 'A', guardianPhone: '9841000001' })
    expect(sent[1].body.birthDate).toBe('')
  })
  const results = [
    result(1, 'new'),
    result(2, 'fix', 'birth_date_invalid', 'section_not_found'),
    result(3, 'new'),
    result(4, 'fix', 'repeated_in_file'),
    result(5, 'fix', 'gender_unknown', 'last_name_required'),
  ]
  results[3].reasons[0].otherRow = 3
  const byRow = outcomesByRow(sent, results)
  const qs = questionsOf(sent, byRow)
  it('groups questions by value and asks once', () => {
    expect(qs.map((q) => q.id)).toEqual([classQuestionId('7C'), genderQuestionId('X'), DATES_QUESTION, dupQuestionId(5, 6)])
    expect(qs.find((q) => q.kind === 'dates')).toMatchObject({ rows: [2, 4, 5, 6, 7], example: { raw: '2071/04/12', iso: '2014-07-28' }, invalid: 1 })
    expect(qs.find((q) => q.kind === 'dup')).toMatchObject({ name: 'Kiran Yadav', sameClass: '7', samePhone: false, bothKept: false })
  })
  it('leaves rows a question covers out of the rows to fix', () => {
    expect(rowsToFix(sent, byRow)).toEqual([])
    expect(fixProblem(sent[1], results[1])).toEqual({ column: 'dateOfBirth', key: 'month', values: { month: 13 } })
    expect(checkCounts(rows.length, results)).toEqual({ total: 5, ready: 2, alreadyHere: 0, held: 3 })
  })
  it('applies answers, fixes and rows left out', () => {
    const next = sentRows(rows, ctx, {
      answers: { [classQuestionId('7C')]: 's7b', [genderQuestionId('X')]: LEAVE, [dupQuestionId(5, 6)]: 'first', [DATES_QUESTION]: 'bs' },
      edits: { 4: { dateOfBirth: '2071/12/02' } },
      leftOut: new Set([2]),
    })
    expect(next.map((s) => s.row)).toEqual([4, 5])
    expect(next[0].body).toMatchObject({ section: 'B', gradeLevel: '7', birthDate: '2015-03-16' })
  })
})

describe('after Add', () => {
  const rows = fileRows({ headers, cells }, m)
  const sent = sentRows(rows, ctx, plan)
  const results = [result(1, 'new'), result(3, 'new'), result(4, 'fix', 'create_failed')]
  it('counts where they went and what was not saved or reached', () => {
    expect(placements(sent, results, classes)).toEqual([
      { grade: '7', letter: 'A', count: 1, failed: 0 },
      { grade: '7', letter: 'B', count: 1, failed: 1 },
    ])
    expect(unsavedRows(sent, results)).toEqual([6])
    expect(unreachedRows(sent, results)).toEqual([4, 7])
  })
  it('summarises an undo, with who was kept and why', () => {
    const s = undoSummary(sent, [
      { row: 1, studentId: 'a', outcome: 'remove', reasons: [] },
      { row: 3, studentId: 'k', outcome: 'keep', reasons: [{ code: 'has_attendance', message: 'Has attendance' }] },
    ], classes)
    expect(s.removed).toBe(1)
    expect(s.kept).toEqual([{ row: 5, studentId: 'k', name: 'Kiran Yadav', reasons: [{ code: 'has_attendance', message: 'Has attendance' }] }])
    expect(s.places).toEqual([
      { grade: '7', letter: 'A', kept: 0 },
      { grade: '7', letter: 'B', kept: 1 },
    ])
  })
  it('writes rows left out with a Why column, and the template with the classes filled in', () => {
    expect(leftOutCsv({ headers, cells }, [{ row: 4, why: 'No month 13' }], 'Why')).toBe(
      'Student Name,DOB,Gender,Class,Parent Mobile,Remarks,Why\nBibek Thapa,2071/13/02,M,7C,9841000002,,No month 13',
    )
    expect(templateCsv(['Name', 'Class'], 1, ['7 A', '7 B'])).toBe('Name,Class\n,7 A\n,7 B')
  })
})
