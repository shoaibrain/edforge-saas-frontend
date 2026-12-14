import { describe, expect, it, vi } from 'vitest'
import { STAGES, groupByStage, stageOf } from '../stages'
import { shiftsFromBells } from '@/lib/scheduling/shifts'
import { buildGradeRows, checksFor, classGroups, classroomsByGrade, ownGradeName, totals } from '../grades'
import { currentShift, planShiftMove, runShiftMove, shiftOptions } from '../shift-move'
import { nextLabels } from '../useGradeWrites'
import { addableCodes } from '../useGradeDraft'
import { BELLS, CLASSROOMS, COURSES } from './fixtures'

describe('stages (display only)', () => {
  it('groups by the school’s own codes in stage order, with Other for codes no stage lists', () => {
    const groups = groupByStage(['NUR', '1', 'X1', 'PG', '6', '11'], (c) => c)
    expect(groups.map((g) => [g.stage.id, g.items])).toEqual([
      ['early', ['NUR', 'PG']],
      ['primary', ['1']],
      ['lowerSecondary', ['6']],
      ['higherSecondary', ['11']],
      ['other', ['X1']],
    ])
  })

  it('never relabels or normalises a code: PG and NUR stay PG and NUR', () => {
    expect(stageOf('PG').id).toBe('early')
    const groups = groupByStage([{ code: 'PG' }, { code: 'NUR' }], (r) => r.code)
    expect(groups[0]!.items.map((r) => r.code)).toEqual(['PG', 'NUR'])
    expect(STAGES.flatMap((s) => s.codes)).not.toContain('Nursery')
  })

  it('reads the school’s own name in the language, and none when it has none', () => {
    const labels = { NUR: { 'ne-NP': 'नर्सरी', en: 'Nursery' } }
    expect(ownGradeName(labels, 'NUR', 'ne')).toBe('नर्सरी')
    expect(ownGradeName(labels, 'NUR', 'en-US')).toBe('Nursery')
    expect(ownGradeName(labels, 'LKG', 'en')).toBeUndefined()
  })
})

describe('counts per grade', () => {
  const shifts = shiftsFromBells(BELLS, '2026-06-01')
  const rows = buildGradeRows({ codes: ['NUR', '1', '2', '11'], nameOf: (c) => `Grade ${c}`, classrooms: classroomsByGrade(CLASSROOMS, COURSES), shifts })

  it('counts each grade’s classrooms and students through the classroom’s course', () => {
    expect(rows.map((r) => [r.code, r.classrooms?.map((c) => c.short), r.students])).toEqual([
      ['NUR', ['A', 'B'], 41],
      ['1', ['A'], 27],
      ['2', [], 0],
      ['11', [], 0],
    ])
  })

  it('puts a classroom of a multi-grade course under one grade, so the grades sum to the totals', () => {
    expect(rows.reduce((n, r) => n + (r.students ?? 0), 0)).toBe(68)
    expect(totals(rows)).toEqual({ classrooms: 3, students: 68 })
  })

  it('picks the grade named in the section, else the lowest grade of the course', () => {
    const courses = [{ courseId: 'c-910', gradeLevels: ['9', '10'] }]
    const rooms = ['10A', 'Grade 9 B', 'Section C'].map((sectionName, i) => ({ sectionId: `s${i}`, sectionName, courseId: 'c-910', studentCount: 10 }))
    const by = classroomsByGrade(rooms, courses)
    expect(by.get('10')?.map((c) => c.name)).toEqual(['10A'])
    expect(by.get('9')?.map((c) => c.name)).toEqual(['Grade 9 B', 'Section C'])
  })

  it('lists a classroom without a class teacher, then a grade without a classroom', () => {
    expect(checksFor(rows).map((c) => (c.kind === 'noTeacher' ? `teacher:${c.classroom.name}` : `room:${c.code}`))).toEqual(['teacher:Nursery B', 'room:2', 'room:11'])
  })

  it('leaves the figures out when the classrooms could not be read', () => {
    const unknown = buildGradeRows({ codes: ['1'], nameOf: String, classrooms: null, shifts })
    expect(unknown[0]).toMatchObject({ classrooms: null, students: null })
    expect(totals(unknown)).toBeNull()
    expect(checksFor(unknown)).toEqual([])
  })
})

describe('a grade of subject classrooms (#1069)', () => {
  const shifts = shiftsFromBells([], '2026-06-01')
  const courses = ['math', 'english', 'nepali', 'rhymes'].map((s) => ({ courseId: `c-${s}`, gradeLevels: ['NUR'] }))
  // Nursery: 3 classes ('A' 29, 'B' 28, 'C' 29) x 4 subjects = 12 subject classrooms; one Math 'C' classroom has no teacher.
  const nursery = (['A', 'B', 'C'] as const).flatMap((g, gi) =>
    courses.map((c, ci) => ({ sectionId: `${g}-${ci}`, sectionNumber: `'${g}'`, sectionName: `Nur '${g}' ${c.courseId}`, courseId: c.courseId, studentCount: [29, 28, 29][gi]!, ...(g === 'C' && ci === 0 ? {} : { primaryTeacherId: 't' }) })),
  )

  it('counts each Nursery student once and shows one chip per class, not per subject', () => {
    const [row] = buildGradeRows({ codes: ['NUR'], nameOf: () => 'Nursery', classrooms: classroomsByGrade(nursery, courses), shifts })
    expect(row!.classrooms).toHaveLength(12)
    expect(row!.groups!.map((g) => [g.short, g.students, g.sectionIds.length, g.hasTeacher, g.uneven])).toEqual([
      ['A', 29, 4, true, false],
      ['B', 28, 4, true, false],
      ['C', 29, 4, false, false],
    ])
    expect(row!.students).toBe(86)
    expect(totals([row!])).toEqual({ classrooms: 3, students: 86 })
  })

  it('takes students from the year’s enrolments when the server has them', () => {
    const [row] = buildGradeRows({ codes: ['NUR'], nameOf: () => 'Nursery', classrooms: classroomsByGrade(nursery, courses), shifts, enrolled: { NUR: 84 } })
    expect(row!.students).toBe(84)
    expect(totals([row!], 612)).toEqual({ classrooms: 3, students: 612 })
  })

  it('sizes a class by the count most of its subject classrooms share, not by one with extra students', () => {
    // The test tenant's Nursery 'NA2': Math 18 (8 students also in 'NA'), every other subject 10.
    const room = (sectionId: string, students: number) => ({ sectionId, short: 'NA2', name: 'NA2', students, hasTeacher: true, teacherName: null })
    const [group] = classGroups([room('m', 18), room('e', 10), room('n', 10), room('r', 10)])
    expect(group).toMatchObject({ students: 10, uneven: true })
  })

  it('keeps classes with different letters apart', () => {
    expect(classGroups([{ sectionId: 'x', short: 'A', name: 'A', students: 3, hasTeacher: true, teacherName: null }, { sectionId: 'y', short: '’B’', name: 'B', students: 4, hasTeacher: true, teacherName: null }]).map((g) => g.short)).toEqual(['A', 'B'])
  })
})

describe('moving a grade between shifts', () => {
  const options = shiftOptions(BELLS, '2026-06-01')

  it('offers each graded regular bell in effect, then the default', () => {
    expect(options.map((o) => [o.name, o.isDefault])).toEqual([
      ['Morning shift', false],
      ['Day shift', true],
    ])
    expect(currentShift(options, 'NUR')?.name).toBe('Morning shift')
    expect(currentShift(options, '1')?.name).toBe('Day shift')
  })

  it('takes the grade off the old bell and adds nothing for the default', () => {
    expect(planShiftMove(options, 'NUR', 'bell-day')).toEqual({ remove: { bellScheduleId: 'bell-morning', gradeLevels: ['PG'] }, add: null })
  })

  it('adds a grade to a shift', () => {
    expect(planShiftMove(options, '1', 'bell-morning')).toEqual({ remove: null, add: { bellScheduleId: 'bell-morning', gradeLevels: ['PG', 'NUR', '1'] } })
  })

  it('does nothing when the grade is already there', () => {
    expect(planShiftMove(options, 'NUR', 'bell-morning')).toEqual({ remove: null, add: null })
  })

  it('puts the grade back on its old bell when the add is refused', async () => {
    const both = [
      ...options,
      { bellScheduleId: 'bell-late', name: 'Late shift', start: '12:00', end: '17:00', isDefault: false, gradeLevels: ['9'] },
    ]
    const writes: unknown[] = []
    const write = vi.fn(async (w: { bellScheduleId: string }) => {
      writes.push(w)
      if (w.bellScheduleId === 'bell-late') throw new Error('conflict')
    })
    await expect(runShiftMove(planShiftMove(both, 'NUR', 'bell-late'), both, write)).rejects.toThrow('conflict')
    expect(writes).toEqual([
      { bellScheduleId: 'bell-morning', gradeLevels: ['PG'] },
      { bellScheduleId: 'bell-late', gradeLevels: ['9', 'NUR'] },
      { bellScheduleId: 'bell-morning', gradeLevels: ['PG', 'NUR'] },
    ])
  })
})

describe('the grade’s name', () => {
  it('sets the name under the saved locale key, keeping the others', () => {
    expect(nextLabels({ NUR: { 'ne-NP': 'नर्सरी' } }, 'NUR', 'en', 'Little ones', 'Nursery', ['NUR', '1'])).toEqual({ NUR: { 'ne-NP': 'नर्सरी', en: 'Little ones' } })
    expect(nextLabels({ NUR: { 'ne-NP': 'नर्सरी' } }, 'NUR', 'ne', 'शिशु', 'Nursery', ['NUR'])).toEqual({ NUR: { 'ne-NP': 'शिशु' } })
  })

  it('clears a blank name or the catalog name, and drops names of grades the school no longer has', () => {
    expect(nextLabels({ NUR: { en: 'Little ones' }, '12': { en: 'Final' } }, 'NUR', 'en', 'Nursery', 'Nursery', ['NUR'])).toEqual({})
    expect(nextLabels({ NUR: { en: 'Little ones' } }, 'NUR', 'en', '  ', 'Nursery', ['NUR'])).toEqual({})
  })

  it('offers only the archetype’s grades the school doesn’t have yet', () => {
    expect(addableCodes(['PG', 'NUR', '1', '2'], ['NUR', '1'])).toEqual(['PG', '2'])
    expect(addableCodes(null, ['1']).length).toBeGreaterThan(10)
  })
})
