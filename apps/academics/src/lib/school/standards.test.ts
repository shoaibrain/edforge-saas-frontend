import { describe, expect, it } from 'vitest'
import type { LearningStandard } from '../../types/wave1'
import { coverageSets, descendantIds, filterStandards, gradesOf, groupBySubject, outcomeIds, standardsForest, subjectsOf, type StandardsFilter } from './standards'

function s(id: string, code: string, extra: Partial<LearningStandard> = {}): LearningStandard {
  return {
    learningStandardId: id,
    contentStandardId: 'ncf',
    schoolId: 'school-1',
    learningStandardItemCode: code,
    description: `Standard ${code}`,
    gradeLevels: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 'u',
    ...extra,
  }
}

const CATALOGUE = [
  s('c1', 'SCI.C1', { academicSubjectDescriptor: 'Science', description: 'Scientific inquiry', learningStandardCategory: 'competency' }),
  s('o1', 'SCI.6.1', { academicSubjectDescriptor: 'Science', parentLearningStandardId: 'c1', gradeLevels: ['6'], description: 'Names the parts of a plant' }),
  s('o2', 'SCI.7.1', { academicSubjectDescriptor: 'Science', parentLearningStandardId: 'c1', gradeLevels: ['7'], description: 'Explains photosynthesis' }),
  s('m1', 'MAT.6.1', { academicSubjectDescriptor: 'Mathematics', gradeLevels: ['6'], description: 'Adds fractions' }),
  s('x1', 'GEN.1'),
  s('other', 'IG.1', { contentStandardId: 'igcse', academicSubjectDescriptor: 'Science' }),
]
const ALL: StandardsFilter = { frameworkId: 'ncf', subject: null, grade: null, query: '' }

describe('standards browser', () => {
  it('counts outcomes as standards with no child', () => {
    expect([...outcomeIds(CATALOGUE)].sort()).toEqual(['m1', 'o1', 'o2', 'other', 'x1'])
  })

  it('keeps an ancestor of every match, and only the framework asked for', () => {
    const { shown, matched } = filterStandards(CATALOGUE, { ...ALL, query: 'photosynth' })
    expect(shown.map((x) => x.learningStandardId)).toEqual(['c1', 'o2'])
    expect([...matched]).toEqual(['o2'])
    expect(filterStandards(CATALOGUE, ALL).shown.map((x) => x.learningStandardId)).not.toContain('other')
  })

  it('filters by subject and grade the way the server compares them', () => {
    expect(filterStandards(CATALOGUE, { ...ALL, grade: ' 6 ' }).shown.map((x) => x.learningStandardId)).toEqual(['c1', 'o1', 'm1'])
    expect(filterStandards(CATALOGUE, { ...ALL, subject: 'mathematics' }).shown.map((x) => x.learningStandardId)).toEqual(['m1'])
    expect(filterStandards(CATALOGUE, { ...ALL, query: 'sci.6' }).matched).toEqual(new Set(['o1']))
  })

  it('builds the forest and groups it by subject, no subject last', () => {
    const groups = groupBySubject(standardsForest(filterStandards(CATALOGUE, ALL).shown))
    expect(groups.map((g) => g.subject)).toEqual(['Mathematics', 'Science', null])
    const science = groups[1].roots
    expect(science.map((r) => r.standard.learningStandardId)).toEqual(['c1'])
    expect(science[0].children.map((c) => c.standard.learningStandardId)).toEqual(['o1', 'o2'])
    expect(descendantIds(science[0])).toEqual(['o1', 'o2'])
  })

  it('lists subjects and grades in order', () => {
    expect(subjectsOf(CATALOGUE)).toEqual(['Mathematics', 'Science'])
    expect(gradesOf(CATALOGUE)).toEqual(['6', '7'])
  })

  it('takes aligned and assessed outcomes from every coverage row', () => {
    const row = { courseId: 'k', courseCode: 'K', courseName: 'K', gradeLevel: '6', aligned: 2, assessed: 1, evidence: { classworkItems: 1, examPapers: 0 } }
    const sets = coverageSets([
      { ...row, alignedOutcomeIds: ['o1', 'm1'], assessedOutcomeIds: ['o1'] },
      { ...row, gradeLevel: '7', alignedOutcomeIds: ['o2'], assessedOutcomeIds: [] },
    ])
    expect([...sets.aligned]).toEqual(['o1', 'm1', 'o2'])
    expect([...sets.assessed]).toEqual(['o1'])
  })
})
