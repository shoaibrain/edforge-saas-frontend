import { describe, expect, it } from 'vitest'
import { guessMatches, importPayload, kindCounts, mappingColumns, missingRequired, readDate, readGender, readGrade, readRows, reasonNote, registerRows, rowsToFixCsv, savedMatches, serverRows, templateCsv } from './import'
import type { ImportRowResult } from '../../types/wave1'

const grades = ['NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']

describe('matching columns', () => {
  it('guesses by header names and synonyms, each column once', () => {
    const m = guessMatches(['S.N', 'FullName', 'DOB', 'Sex', 'Class', 'Guardian Contact Number', 'Phone'])
    expect(m.fullName).toBe(1)
    expect(m.dateOfBirth).toBe(2)
    expect(m.gender).toBe(3)
    expect(m.gradeLevel).toBe(4)
    expect(m.guardianPhone).toBe(5)
    expect(m.firstName).toBeNull()
    expect(missingRequired(m)).toEqual([])
  })
  it('matches the template headers by their labels', () => {
    const m = guessMatches(['First name', 'Last name', 'Birthday'], { firstName: 'First name', lastName: 'Last name', dateOfBirth: 'Birthday' })
    expect([m.firstName, m.lastName, m.dateOfBirth]).toEqual([0, 1, 2])
    expect(missingRequired(m)).toEqual(['gender', 'gradeLevel'])
  })
  it('matches a saved mapping first, then guesses the rest; unnamed columns are not saved', () => {
    const headers = ['Roll', 'Pupil', 'Born on', 'Sex', 'Std', '']
    const m = savedMatches(headers, { fullName: 'pupil', dateOfBirth: 'Born On', gradeLevel: 'Std', guardianPhone: 'Not in this file' })
    expect([m.fullName, m.dateOfBirth, m.gradeLevel, m.gender, m.guardianPhone]).toEqual([1, 2, 4, 3, null])
    expect(missingRequired(m)).toEqual([])
    expect(mappingColumns(headers, { ...m, guardianEmail: 5 })).toEqual({ fullName: 'Pupil', dateOfBirth: 'Born on', gender: 'Sex', gradeLevel: 'Std' })
  })
})

describe('reading cells', () => {
  it('reads AD, BS and Excel birthdays', () => {
    expect(readDate('2015-08-28')).toBe('2015-08-28')
    expect(readDate('2015/8/5')).toBe('2015-08-05')
    expect(readDate('2072-05-12')).toBe('2015-08-29')
    expect(readDate(42244)).toBe('2015-08-28')
    expect(readDate('28/08/2015')).toBeNull()
    expect(readDate('2015-02-30')).toBeNull()
  })
  it('reads gender and grade labels', () => {
    expect(readGender('F')).toBe('female')
    expect(readGender('Boy')).toBe('male')
    expect(readGender('x')).toBeNull()
    expect(readGrade('Class 9', grades)).toBe('9')
    expect(readGrade('grade 04', grades)).toBe('4')
    expect(readGrade('ukg', grades)).toBe('UKG')
    expect(readGrade('11', grades)).toBeNull()
  })
})

describe('the server dry run as Check rows', () => {
  const m = guessMatches(['First name', 'Last name', 'Birthday', 'Gender', 'Grade', 'Guardian name'])
  const cells = [
    ['Sujal', 'Shrestha', '2071-09-04', 'M', 'Grade 6', 'Ram Shrestha'],
    ['Priya', 'Adhikari', '2015-08-28', 'F', '6', ''],
    ['Kabita', 'Rai', '2011-07-19', 'F', 'Class 11', ''],
    ['Sujal', 'Shrestha', '2071-09-04', 'M', '6', ''],
    ['', '', '', '', '', ''],
    ['Hari', 'Lama', 'soon', 'Boy?', '1', ''],
    ['Manisha', 'Chaudhary', '2017-02-14', 'F', '4', ''],
    ['Asha', 'Tamang', '2016-01-01', 'F', '3', ''],
  ]
  const read = readRows(cells, m, grades)
  const results: ImportRowResult[] = [
    { row: 1, outcome: 'new', reasons: [] },
    { row: 2, outcome: 'skip', studentId: 'p', reasons: [{ code: 'already_here', message: 'Same name and birthday', studentIds: ['p'] }] },
    { row: 3, outcome: 'fix', reasons: [{ code: 'grade_required', field: 'gradeLevel', message: 'Grade level is required' }] },
    { row: 4, outcome: 'new', reasons: [{ code: 'repeated_in_file', message: 'The same child as row 1', otherRow: 1 }, { code: 'possible_duplicate', message: 'Similar name', studentIds: ['zz'] }] },
    { row: 5, outcome: 'skip', reasons: [{ code: 'empty_row', message: 'The row is empty' }] },
    { row: 6, outcome: 'fix', reasons: [{ code: 'birth_date_invalid', field: 'birthDate', message: 'Birth date is required' }] },
    { row: 7, outcome: 'update', studentId: 'm', reasons: [{ code: 'returning_student', message: 'A student who left', studentIds: ['m'] }] },
    { row: 8, outcome: 'fix', reasons: [{ code: 'reenroll_failed' as never, message: 'Could not re-enroll' }] },
  ]
  const numbers: Record<string, string> = { p: 'S-267', m: 'S-253' }
  const rows = serverRows(read, results, (id) => numbers[id])

  it("takes each row's outcome from the server and its reasons in our words, with what the file held", () => {
    expect(rows.map((r) => [r.row, r.kind, r.notes.map((n) => n.key)])).toEqual([
      [2, 'new', []],
      [3, 'skip', ['alreadyHere']],
      [4, 'fix', ['grade']],
      [5, 'new', ['sameInFile', 'possibleDuplicateAny']],
      [6, 'skip', ['empty']],
      [7, 'fix', ['birthday']],
      [8, 'update', ['returning']],
      [9, 'fix', ['server']],
    ])
    expect(rows[0].dateOfBirth).toBe('2014-12-19')
    expect(rows[1].notes[0].values).toEqual({ id: 'S-267' })
    expect(rows[2].notes[0].values).toEqual({ value: 'Class 11' })
    expect(rows[3].notes[0].values).toEqual({ row: 2 })
    expect(rows[5].notes[0].values).toEqual({ value: 'soon' })
    expect(rows[7].notes[0].values).toEqual({ message: 'Could not re-enroll' })
    expect(kindCounts(rows)).toEqual({ new: 2, update: 1, fix: 3, skip: 2 })
  })

  it('keeps the server message for a code it does not know, and for a match it cannot name', () => {
    expect(reasonNote({ code: 'brand_new' as never, message: 'Something new' }, read[0], () => undefined)).toEqual({ key: 'server', values: { message: 'Something new' } })
    expect(reasonNote({ code: 'already_here', message: 'Same name and birthday', studentIds: ['x'] }, read[0], () => undefined)).toEqual({ key: 'server', values: { message: 'Same name and birthday' } })
  })

  it('builds the import row (an unread gender goes as typed) and the rows-to-fix CSV', () => {
    expect(importPayload(read[0])).toEqual({ firstName: 'Sujal', lastName: 'Shrestha', birthDate: '2014-12-19', gender: 'male', gradeLevel: '6', guardianName: 'Ram Shrestha' })
    expect(importPayload(read[5])).toMatchObject({ birthDate: '', gender: 'Boy?' })
    const csv = rowsToFixCsv(rows, ['Row', 'Student', 'Fix'], (r) => r.notes.map((n) => n.key).join(' '))
    expect(csv.split('\n')).toEqual(['Row,Student,Fix', '4,Kabita Rai,grade', '7,Hari Lama,birthday', '9,Asha Tamang,server'])
  })

  it('splits a full name into first and last', () => {
    const fm = guessMatches(['Name', 'DOB', 'Gender', 'Class'])
    expect(readRows([['Ram Bahadur Thapa', '2015-01-01', 'M', '3']], fm, grades)[0]).toMatchObject({ firstName: 'Ram Bahadur', lastName: 'Thapa' })
  })
})

describe('register dry run', () => {
  it('turns findings and duplicates into rows', () => {
    const rows = registerRows(
      [{ FullName: 'Sujal Shrestha', 'Student Id': '1', DOB: '2071-09-04', CurrentClass: '6' }, { FullName: 'Ritesh Yadav', 'Student Id': '2', DOB: '2090-03-31', CurrentClass: '2' }, { FullName: 'Priya', 'Student Id': '3', CurrentClass: '6' }, {}],
      { findings: [{ row: 2, level: 'error', message: 'DOB in the future' }, { row: 1, level: 'warn', message: 'No guardian' }], duplicates: [{ row: 3, emisStudentId: '3' }] },
      grades,
    )
    expect(rows.map((r) => [r.row, r.kind, r.notes[0]?.values?.message ?? r.notes[0]?.key ?? null])).toEqual([
      [2, 'new', 'No guardian'],
      [3, 'fix', 'DOB in the future'],
      [4, 'skip', 'alreadyHereReporting'],
      [5, 'skip', 'empty'],
    ])
  })
})

describe('csv helpers', () => {
  it('writes the template', () => {
    expect(templateCsv(['First name', 'Notes'], ['Asha', 'a, b'])).toBe('First name,Notes\nAsha,"a, b"')
  })
})
