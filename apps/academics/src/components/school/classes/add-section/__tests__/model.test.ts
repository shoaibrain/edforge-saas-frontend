import { describe, expect, it } from 'vitest'
import { gradeSections, type ClassroomRow } from '../../../../../lib/grade-sections'
import { fullestGrade, gradeChoices, letterIssue, nextLetter, seatsValue } from '../model'

const row = (id: string, grade: string, identifier: string, over: Partial<ClassroomRow & { capacity: number | null }> = {}) =>
  ({ id, title: identifier, subject: 'Math', identifier, grade, teacher: '', teacherId: '', students: 18, recorded: null, meetsToday: true, due: true, register: false, mine: false, capacity: 20, ...over }) as ClassroomRow & { capacity: number | null }

const choicesOf = (rows: (ClassroomRow & { capacity: number | null })[]) => gradeChoices(gradeSections(rows, (g) => Number(g) || 0), rows)

describe('add a section: what the year offers', () => {
  it('lists each grade with the classes a new one can copy', () => {
    const [seven] = choicesOf([row('a', '7', '7 A'), row('b', '7', '7 B', { students: 17 }), row('s', '7', '7 B', { subject: 'Science', students: 17 })])
    expect(seven!.grade).toBe('7')
    expect(seven!.taken).toEqual(['A', 'B'])
    expect(seven!.classes.map((c) => [c.letter, c.copyLetter, c.students, c.capacity])).toEqual([['A', 'A', 18, 20], ['B', 'B', 17, 20]])
    expect(seven!.classes[1]!.subjects.sort()).toEqual(['Math', 'Science'])
  })

  it('leaves out a grade whose class has no letter to copy by', () => {
    expect(choicesOf([row('a', '3', '3')])).toEqual([])
  })

  it('starts on the fullest grade', () => {
    expect(fullestGrade(choicesOf([row('a', '6', '6 A', { students: 10 }), row('b', '7', '7 A')]))).toBe('7')
  })

  it('offers the next letter only for single letters', () => {
    expect(nextLetter(['A', 'B'])).toBe('C')
    expect(nextLetter(['BLUE'])).toBe('')
    expect(nextLetter(['Z'])).toBe('')
  })

  it('refuses a letter in use or one the server would not take', () => {
    expect(letterIssue('b', ['A', 'B'])).toBe('taken')
    expect(letterIssue('', [])).toBe('missing')
    expect(letterIssue('C-', [])).toBe('invalid')
    expect(letterIssue('c', ['A'])).toBeNull()
  })

  it('takes 1 to 500 seats', () => {
    expect([seatsValue('20'), seatsValue('0'), seatsValue('501'), seatsValue('2.5')]).toEqual([20, null, null, null])
  })
})
