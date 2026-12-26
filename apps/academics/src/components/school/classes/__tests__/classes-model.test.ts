import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { canonicalGrade, classGroups, studentsIn, classNames, earlyGrades, gradeRank, matchesPreset, matchesSearch, nearlyFull, sectionLetter, sortClasses, type ClassRow } from '../classes-model'

const i18n = initI18n()
const t = ((k: string, o?: Record<string, unknown>) => i18n.t(k, { ns: 'academics', ...o })) as (k: string, o?: Record<string, unknown>) => string
const same = (s: string) => s
const EARLY = new Set(['K', '1', '2'])
const row = (grade: string, letter: string, o: Partial<ClassRow> = {}): ClassRow => ({
  id: `${grade}${letter}`,
  grade,
  letter,
  pre: EARLY.has(grade),
  code: `${grade} ${letter}`,
  name: `Grade ${grade} ${letter}`,
  group: EARLY.has(grade) ? 'pre' : grade,
  teacherId: null,
  teacherName: null,
  students: 20,
  register: true,
  capacity: 40,
  room: null,
  today: 'taken',
  classroomIds: [],
  ...o,
})

describe('classes model', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en')
  })

  it('reads the school grade labels as the descriptor reads them', () => {
    expect(canonicalGrade('Kindergarten')).toBe('K')
    expect(canonicalGrade('07')).toBe('7')
    expect(['10', 'K', '2', '12'].sort((a, b) => gradeRank(a) - gradeRank(b))).toEqual(['K', '2', '10', '12'])
  })

  it('groups the first grades with one class each, and only a run of two or more', () => {
    expect([...earlyGrades(new Map([['K', 1], ['1', 1], ['2', 1], ['3', 2], ['4', 1]]))]).toEqual(['K', '1', '2'])
    expect([...earlyGrades(new Map([['K', 1], ['1', 2]]))]).toEqual([])
    expect([...earlyGrades(new Map([['K', 2], ['1', 1], ['2', 1]]))]).toEqual([])
  })

  it('names one of several sections "8 B", a single section by its grade, an early grade by its word', () => {
    expect(classNames('8', 'B', false, false, t, same, 'en')).toEqual({ code: '8 B', name: 'Grade 8 B' })
    expect(classNames('11', 'A', true, false, t, same, 'en')).toEqual({ code: '11', name: 'Grade 11' })
    expect(classNames('K', 'A', true, true, t, same, 'en')).toEqual({ code: 'Kindergarten', name: 'Kindergarten' })
    expect(classNames('1', 'A', true, true, t, same, 'en')).toEqual({ code: 'Grade 1', name: 'Grade 1' })
  })

  it('says the section letter in Nepali letters in Nepali', () => {
    expect(sectionLetter('B', 'ne')).toBe('ख')
    expect(sectionLetter('B', 'en')).toBe('B')
  })

  it('calls a class nearly full at 90% of its seats', () => {
    expect(nearlyFull(36, 40)).toBe(true)
    expect(nearlyFull(35, 40)).toBe(false)
    expect(nearlyFull(36, null)).toBe(false)
  })

  it('counts each student once, not once per subject class', () => {
    const rows = sortClasses([row('7', 'A', { register: false }), row('7', 'B', { register: false })])
    expect(classGroups(rows, rows, t, String, same, false, { '07': { total: 12 } })[0]!.sub).toBe('2 sections · 12 students')
    expect(classGroups(rows, rows, t, String, same, false)[0]!.sub).toBe('2 sections')
    expect(studentsIn(rows, 36)).toBe(36)
    expect(studentsIn(rows, undefined)).toBeUndefined()
    expect(studentsIn([row('7', 'A'), row('7', 'B')], undefined)).toBe(40)
  })

  it('heads "Kindergarten to Grade 2" first, then each grade with its count line', () => {
    const rows = sortClasses([row('8', 'B', { today: 'notTaken' }), row('1', 'A'), row('8', 'A'), row('K', 'A'), row('2', 'A'), row('11', 'A')])
    expect(rows.map((r) => r.id)).toEqual(['KA', '1A', '2A', '8A', '8B', '11A'])
    expect(classGroups(rows, rows, t, String, same, true)).toEqual([
      { at: 0, label: 'Kindergarten to Grade 2', sub: '3 classes · 60 students' },
      { at: 3, label: 'Grade 8', sub: '2 sections · 40 students · 1 not marked' },
      { at: 5, label: 'Grade 11', sub: 'one section · 20 students' },
    ])
    expect(classGroups(rows, rows, t, String, same, false)[1]!.sub).toBe('2 sections · 40 students')
  })

  it('keeps To fix to classes with no homeroom teacher or a grade mismatch', () => {
    const staffed = row('9', 'B', { teacherName: 'Ana Ruiz' })
    expect(matchesPreset(staffed, 'tofix', new Set())).toBe(false)
    expect(matchesPreset(staffed, 'tofix', new Set(['9B']))).toBe(true)
    expect(matchesPreset(row('9', 'A'), 'tofix', new Set())).toBe(true)
    expect(matchesPreset(row('9', 'A', { today: 'notTaken' }), 'not', new Set())).toBe(true)
  })

  it('searches the class, its grade and its homeroom teacher anywhere in the word', () => {
    const r = row('8', 'B', { teacherName: 'Claire Sullivan' })
    expect(matchesSearch(r, 'sulliv', 'Grade 8')).toBe(true)
    expect(matchesSearch(r, 'grade 8', 'Grade 8')).toBe(true)
    expect(matchesSearch(r, 'hendricks', 'Grade 8')).toBe(false)
  })
})
