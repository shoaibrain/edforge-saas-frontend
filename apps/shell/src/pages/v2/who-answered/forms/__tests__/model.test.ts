import { describe, expect, it } from 'vitest'
import type { GuardianFormResponseDto } from '@aibrains/shared-types'
import { forClasses, grouped, whoFor } from '../model'

const form = (formId: string, over: Partial<GuardianFormResponseDto>) => ({ formId, status: 'published', dueDate: '2027-03-01', ...over }) as GuardianFormResponseDto
const rooms = [{ sectionId: 'b', gradeLevel: '8' }]

describe('family forms list', () => {
  it('shows a teacher only the sent forms that reach their classes', () => {
    const forms = [
      form('school', {}),
      form('grade', { gradeLevels: ['8'] }),
      form('other-grade', { gradeLevels: ['4'] }),
      form('room', { sectionIds: ['b'] }),
      form('other-room', { sectionIds: ['c'] }),
      form('draft', { status: 'draft' }),
    ]
    expect(forClasses(forms, rooms).map((f) => f.formId)).toEqual(['school', 'grade', 'room'])
    expect(forClasses(forms, [])).toEqual([])
  })

  it('orders the groups, soonest last day first and the latest closed first', () => {
    const groups = grouped([
      form('late', { dueDate: '2027-03-12' }),
      form('soon', { dueDate: '2027-02-26' }),
      form('old', { status: 'closed', dueDate: '2026-12-11' }),
      form('recent', { status: 'closed', dueDate: '2027-01-22' }),
    ])
    expect(groups.map((g) => [g.title, g.rows.map((f) => f.formId)])).toEqual([
      ['Families are answering', ['soon', 'late']],
      ['Closed', ['recent', 'old']],
    ])
  })

  it('says who a form is for', () => {
    const name = (id: string) => ({ b: 'Grade 8 B', c: 'Grade 8 C' })[id]
    expect(whoFor(form('a', {}), name)).toBe('Whole school')
    expect(whoFor(form('a', { gradeLevels: ['8', '6', '7'] }), name)).toBe('Grades 6 to 8')
    expect(whoFor(form('a', { sectionIds: ['c', 'b'] }), name)).toBe('8 B and 8 C')
    expect(whoFor(form('a', { sectionIds: ['b', 'gone'] }), name)).toBe('2 classes')
  })
})
