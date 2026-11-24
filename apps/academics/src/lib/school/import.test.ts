import { describe, expect, it } from 'vitest'
import { checkRows, chunks, guessMatches, importPayload, kindCounts, missingRequired, readDate, readGender, readGrade, readRows, registerRows, rowsToFixCsv, templateCsv } from './import'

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

describe('checking rows', () => {
  const m = guessMatches(['First name', 'Last name', 'Birthday', 'Gender', 'Grade', 'Guardian name'])
  const cells = [
    ['Sujal', 'Shrestha', '2071-09-04', 'M', 'Grade 6', 'Ram Shrestha'],
    ['Priya', 'Adhikari', '2015-08-28', 'F', '6', ''],
    ['Manisha', 'Chaudhary', '2017-02-14', 'F', '4', ''],
    ['Ritesh', 'Yadav', '2090-03-31', 'M', '2', ''],
    ['Kabita', 'Rai', '2011-07-19', 'F', 'Class 11', ''],
    ['Sujal', 'Shrestha', '2071-09-04', 'M', '6', ''],
    ['', '', '', '', '', ''],
    ['A', 'B', '2015-01-01', 'M', '1', ''],
    ['Hari', 'Lama', 'soon', 'M', '1', ''],
  ]
  const roster = [
    { studentId: 'p', firstName: 'Priya', lastName: 'Adhikari', currentGradeLevel: '6', status: 'active', studentNumber: 'S-267', dateOfBirth: '2015-08-28' },
    { studentId: 'm', firstName: 'Manisha', lastName: 'Chaudhary', currentGradeLevel: '4', status: 'withdrawn', studentNumber: 'S-253', dateOfBirth: '2017-02-14' },
  ]
  const rows = checkRows(readRows(cells, m, grades), { today: '2026-11-18', roster })

  it('sorts each row into new, already here, needs a fix or skip, with the reason', () => {
    expect(rows.map((r) => [r.row, r.kind, r.note?.key ?? null])).toEqual([
      [2, 'new', null],
      [3, 'match', 'alreadyHere'],
      [4, 'match', 'leftBefore'],
      [5, 'fix', 'future'],
      [6, 'fix', 'grade'],
      [7, 'fix', 'sameInFile'],
      [8, 'skip', 'empty'],
      [9, 'fix', 'name'],
      [10, 'fix', 'birthday'],
    ])
    expect(rows[0].dateOfBirth).toBe('2014-12-19')
    expect(rows[2].note?.values).toEqual({ id: 'S-253' })
    expect(rows[5].note?.values).toEqual({ row: 2 })
    expect(kindCounts(rows)).toEqual({ new: 1, match: 2, fix: 5, skip: 1 })
  })

  it('builds the import row and the rows-to-fix CSV', () => {
    expect(importPayload(readRows(cells, m, grades)[0])).toEqual({ firstName: 'Sujal', lastName: 'Shrestha', birthDate: '2014-12-19', gender: 'male', gradeLevel: '6', guardianName: 'Ram Shrestha' })
    const csv = rowsToFixCsv(rows, ['Row', 'Student', 'Fix'], (r) => r.note?.key ?? '')
    expect(csv.split('\n')[1]).toBe('5,Ritesh Yadav,future')
    expect(csv.split('\n')).toHaveLength(6)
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
    expect(rows.map((r) => [r.row, r.kind, r.note?.values?.message ?? r.note?.key ?? null])).toEqual([
      [2, 'new', 'No guardian'],
      [3, 'fix', 'DOB in the future'],
      [4, 'match', 'alreadyHereReporting'],
      [5, 'skip', 'empty'],
    ])
  })
})

describe('csv helpers', () => {
  it('writes the template and splits into chunks', () => {
    expect(templateCsv(['First name', 'Notes'], ['Asha', 'a, b'])).toBe('First name,Notes\nAsha,"a, b"')
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  })
})
