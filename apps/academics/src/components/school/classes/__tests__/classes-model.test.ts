import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { canonicalGrade, classGroups, classNames, gradeRank, isPrePrimaryGrade, nearlyFull, sectionLetter, sortClasses, type ClassRow } from '../classes-model'

const i18n = initI18n()
const t = ((k: string, o?: Record<string, unknown>) => i18n.t(k, { ns: 'academics', ...o })) as (k: string, o?: Record<string, unknown>) => string
const same = (s: string) => s
const row = (grade: string, letter: string, o: Partial<ClassRow> = {}): ClassRow => ({
  id: `${grade}${letter}`,
  grade,
  letter,
  pre: isPrePrimaryGrade(grade),
  code: `${grade} ${letter}`,
  name: `${grade} ${letter}`,
  group: isPrePrimaryGrade(grade) ? 'pre' : grade,
  teacherId: null,
  teacherName: null,
  students: 20,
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
    expect(canonicalGrade('Nursery')).toBe('NUR')
    expect(canonicalGrade(' lkg ')).toBe('LKG')
    expect(['Nursery', 'LKG', 'UKG', 'PG', 'ECD'].every(isPrePrimaryGrade)).toBe(true)
    expect(isPrePrimaryGrade('1')).toBe(false)
    expect(['10', 'UKG', '2', 'Nursery', 'LKG'].sort((a, b) => gradeRank(a) - gradeRank(b))).toEqual(['Nursery', 'LKG', 'UKG', '2', '10'])
  })

  it('names one of several sections "7 B" and a single section by its grade', () => {
    expect(classNames('7', 'B', false, t, same, 'en')).toEqual({ code: '7 B', name: '7 B' })
    expect(classNames('9', 'A', true, t, same, 'en')).toEqual({ code: '9', name: 'Grade 9' })
    expect(classNames('LKG', 'A', true, t, same, 'en').name).toBe('LKG')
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

  it('groups Pre-primary first, then each grade with its count line', () => {
    const rows = sortClasses([row('7', 'B', { today: 'notTaken' }), row('LKG', 'A'), row('7', 'A'), row('Nursery', 'A')])
    expect(rows.map((r) => r.id)).toEqual(['NurseryA', 'LKGA', '7A', '7B'])
    const groups = classGroups(rows, rows, t, String, same, true)
    expect(groups).toEqual([
      { at: 0, label: 'Pre-primary', sub: '2 classes · 40 students' },
      { at: 2, label: 'Grade 7', sub: '2 sections · 40 students · 1 not marked' },
    ])
    expect(classGroups(rows, rows, t, String, same, false)[1]!.sub).toBe('2 sections · 40 students')
  })
})
