import { describe, expect, it } from 'vitest'
import { currentLetter, letterOf, lettersOf, planSectionChange, targetLetters, type SectionRef } from './student-section'

const room = (sectionId: string, courseId: string, sectionNumber: string, extra: Partial<SectionRef> = {}): SectionRef => ({
  sectionId, courseId, courseName: courseId === 'eng' ? 'English' : 'Maths', sectionNumber, gradeLevel: '2', ...extra,
})
const all = [room('e-a', 'eng', 'A'), room('e-b', 'eng', 'B'), room('m-a', 'math', '2A'), room('m-b', 'math', 'Maths 2 B')]

describe('letterOf with real section names', () => {
  it('reads the name, not the running number', () => {
    expect(letterOf({ sectionNumber: '001', sectionName: 'UKG SECTION A', courseName: 'English' })).toBe('A')
    expect(letterOf({ sectionNumber: '002', sectionName: 'UKG Section B', gradeLevel: 'UKG' })).toBe('B')
    expect(letterOf({ sectionNumber: 'B', gradeLevel: '5' })).toBe('B')
    expect(letterOf({ sectionNumber: '003', sectionName: 'UKG Section A (Morning)' })).toBe('A')
  })

  it('gives no section for a classroom name without a section code (QA #1269)', () => {
    expect(letterOf({ sectionNumber: '004', sectionName: 'OPT. MATH - GRADE 9/10 SPLIT - PERIOD 3', courseName: 'Opt. Math' })).toBe('')
    expect(letterOf({ sectionNumber: '005', sectionName: 'World Around Us', gradeLevel: 'UKG' })).toBe('')
    expect(letterOf({ sectionNumber: '001', gradeLevel: 'UKG' })).toBe('')
    expect(letterOf({ sectionNumber: 'क', gradeLevel: '5' })).toBe('क')
    expect(letterOf({ sectionNumber: 'कि', gradeLevel: '5' })).toBe('कि')
  })

  it('falls back to the section number when the name carries no section code', () => {
    expect(letterOf({ sectionNumber: 'B', sectionName: 'Class 5', gradeLevel: '5' })).toBe('B')
    expect(letterOf({ sectionNumber: 'A', sectionName: 'Grade 5', gradeLevel: '5' })).toBe('A')
    expect(letterOf({ sectionNumber: 'B', sectionName: 'Mathematics', courseName: 'Mathematics' })).toBe('B')
  })
})

describe('currentLetter', () => {
  it('is the letter most classrooms share', () => {
    expect(currentLetter([all[0], all[2], all[3]])).toBe('A')
  })

  it('is null when no classroom names a section', () => {
    expect(currentLetter([room('x', 'eng', '2')])).toBeNull()
  })

  it('ignores classrooms whose names carry no section', () => {
    const odd = room('w', 'evs', '009', { sectionName: 'World Around Us', gradeLevel: 'UKG' })
    const ukg = room('u', 'eng', '001', { sectionName: 'UKG SECTION A', gradeLevel: 'UKG' })
    expect(currentLetter([odd, ukg])).toBe('A')
    expect(currentLetter([odd])).toBeNull()
    expect(targetLetters([odd], [odd, room('w2', 'evs', '010', { sectionName: 'Opt. Math Split', gradeLevel: 'UKG' })])).toEqual([])
  })
})

describe('lettersOf', () => {
  it('lists every section the student sits in, so a split shows', () => {
    expect(lettersOf([all[0], all[3]])).toEqual(['A', 'B'])
    expect(lettersOf([all[0], all[2]])).toEqual(['A'])
    expect(lettersOf([room('x', 'eng', '2')])).toEqual([])
  })
})

describe('targetLetters', () => {
  it('lists the letters the siblings of the student classrooms carry', () => {
    expect(targetLetters([all[0], all[2]], all)).toEqual(['A', 'B'])
  })
})

describe('planSectionChange', () => {
  it('moves each classroom to its sibling in the target section', () => {
    const plan = planSectionChange([all[0], all[2]], all, 'B')
    expect(plan.map((s) => [s.kind, s.from.sectionId, 'to' in s ? s.to.sectionId : null])).toEqual([
      ['move', 'e-a', 'e-b'],
      ['move', 'm-a', 'm-b'],
    ])
  })

  it('leaves a classroom already in the section', () => {
    expect(planSectionChange([all[1]], all, 'B')[0].kind).toBe('same')
  })

  it('reports a course with no classroom in the section', () => {
    const only = all.filter((s) => s.sectionId !== 'm-b')
    expect(planSectionChange([all[2]], only, 'B')[0].kind).toBe('missing')
  })

  it('reports two classrooms of the same course and section', () => {
    const twin = [...all, room('e-b2', 'eng', 'B')]
    const step = planSectionChange([all[0]], twin, 'B')[0]
    expect(step).toMatchObject({ kind: 'ambiguous' })
  })

  it('does not plan a move into a full or closed classroom', () => {
    const full = all.map((s) => (s.sectionId === 'e-b' ? { ...s, currentEnrollment: 30, maxEnrollment: 30 } : s))
    expect(planSectionChange([all[0]], full, 'B')[0].kind).toBe('full')
    const closed = all.map((s) => (s.sectionId === 'e-b' ? { ...s, status: 'closed' } : s))
    expect(planSectionChange([all[0]], closed, 'B')[0].kind).toBe('missing')
  })

  it('keeps grades apart on a course that spans several', () => {
    const span = [...all, room('e-b-3', 'eng', 'B', { gradeLevel: '3' })]
    expect(planSectionChange([all[0]], span, 'B')[0]).toMatchObject({ kind: 'move', to: { sectionId: 'e-b' } })
  })
})
