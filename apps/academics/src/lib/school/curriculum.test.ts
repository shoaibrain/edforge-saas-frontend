import { describe, expect, it } from 'vitest'
import {
  bandCounts,
  checkCounts,
  compulsoryColumns,
  courseBands,
  courseFacts,
  creditHours,
  doubleCountsPrePrimary,
  duplicateIds,
  filterFacts,
  gradeCoverage,
  gradeBand,
  gradeMapSummary,
  gradeRows,
  groupFacts,
  groupFactsBy,
  looksLikeTest,
  matchesGradeFocus,
  outsideGrades,
  reportingLine,
  requirement,
  sortFacts,
  subjectColumn,
  subjectGroup,
  type CurriculumCourse,
} from './curriculum'

function course(id: string, name: string, grades: string[], extra: Partial<CurriculumCourse> = {}): CurriculumCourse {
  return { courseId: id, courseName: name, courseCode: id.toUpperCase(), gradeLevels: grades, credits: 1, ...extra }
}

const SCHOOL = ['ECD', 'PPC', 'PK', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']

describe('subjectGroup', () => {
  it('groups by academic subject, sciences together', () => {
    expect(subjectGroup(course('a', 'Physics', ['11'], { academicSubject: 'physics' }))).toBe('science')
    expect(subjectGroup(course('b', 'Opt. Maths', ['9'], { academicSubject: 'optional_mathematics' }))).toBe('optional')
  })
  it('puts all-pre-primary courses in pre-primary, whatever the subject', () => {
    expect(subjectGroup(course('c', 'ECD program', ['ECD', 'PPC', 'PK', 'K']))).toBe('pre_primary')
  })
  it('leaves a course with no subject unclassified', () => {
    expect(subjectGroup(course('d', 'Algebra I', ['06', '07']))).toBe('unclassified')
  })
})

describe('requirement', () => {
  it('optional in Grades 9 and up, school-added below', () => {
    expect(requirement(course('a', 'Opt. CS', ['9', '10'], { academicSubject: 'optional_computer_science' }))).toBe('optional')
    expect(requirement(course('b', 'Computer Science', ['6', '7', '8'], { academicSubject: 'optional_computer_science' }))).toBe('school_added')
  })
  it('elective course types are optional; the rest compulsory', () => {
    expect(requirement(course('c', 'Music', ['5'], { academicSubject: 'mathematics', courseType: 'elective' }))).toBe('optional')
    expect(requirement(course('d', 'Mathematics', ['4', '5'], { academicSubject: 'mathematics', courseType: 'required' }))).toBe('compulsory')
  })
})

describe('pilot academic subjects', () => {
  it('school-added subjects sit with optional and are school-added at any grade', () => {
    for (const subject of ['general_knowledge', 'moral_education', 'computer_science']) {
      const c = course(subject, subject, ['4', '9'], { academicSubject: subject, courseType: 'required' })
      expect(subjectGroup(c)).toBe('optional')
      expect(requirement(c)).toBe('school_added')
      expect(subjectColumn(c, '4')).toBe('opt')
    }
  })
  it('early literacy is pre-primary', () => {
    expect(subjectGroup(course('l', 'Rhymes', ['1'], { academicSubject: 'early_literacy' }))).toBe('pre_primary')
    expect(subjectGroup(course('l2', 'Rhymes', ['LKG', 'UKG'], { academicSubject: 'early_literacy' }))).toBe('pre_primary')
  })
  it('our surroundings meets the PABSON Grades 1–3 core subject', () => {
    const surr = course('s', 'Hamro Serofero', ['1', '2', '3'], { academicSubject: 'our_surroundings' })
    expect(subjectColumn(surr, '2')).toBe('surr')
    expect(compulsoryColumns('PABSON', '2')).toContain('surr')
    const [row] = gradeRows(['2'], [surr], { '2': 10 }, 'PABSON')
    expect(row.cells.surr).toBe(1)
    expect(row.missing).not.toContain('surr')
  })
})

describe('grade bands', () => {
  it('maps codes to NCF bands', () => {
    expect(gradeBand('LKG')).toBe('pre')
    expect(gradeBand('3')).toBe('p13')
    expect(gradeBand('5')).toBe('primary')
    expect(gradeBand('8')).toBe('lower')
    expect(gradeBand('10')).toBe('sec')
    expect(gradeBand('12')).toBe('higher')
    expect(gradeBand('X')).toBeNull()
  })
  it('counts a course across bands in each band', () => {
    const c = course('a', 'Middle School Social Studies', ['5', '6', '7', '8'])
    expect(courseBands(c)).toEqual(['primary', 'lower'])
    const facts = courseFacts([c], SCHOOL)
    expect(bandCounts(facts)).toMatchObject({ primary: 1, lower: 1, sec: 0 })
  })
})

describe('catalog checks', () => {
  it('flags grade codes the school does not run, like 06 for Grade 6', () => {
    expect(outsideGrades(course('a', 'Algebra I', ['06', '7']), SCHOOL)).toEqual(['06'])
  })
  it('flags duplicates only when names and a grade match', () => {
    const ids = duplicateIds([
      course('a', 'Algebra I', ['06', '07']),
      course('b', ' algebra  i', ['07']),
      course('c', 'Algebra I', ['9']),
    ])
    expect([...ids].sort()).toEqual(['a', 'b'])
  })
  it('spots test courses by name or code', () => {
    expect(looksLikeTest(course('a', 'Design Review Test Course', ['5']))).toBe(true)
    expect(looksLikeTest(course('b', 'GB2 smoke course', ['5']))).toBe(true)
    expect(looksLikeTest(course('c', 'Contest Mathematics', ['5']))).toBe(false)
  })
  it('does not ask a pre-primary course for a subject, and counts each check', () => {
    const facts = courseFacts(
      [
        course('a', 'ECD program', ['ECD', 'K']),
        course('b', 'Algebra I', ['06']),
        course('c', 'Algebra I', ['06']),
        course('d', 'Maths', ['4'], { academicSubject: 'mathematics' }),
      ],
      SCHOOL,
    )
    expect(facts[0].checks).toEqual([])
    expect(checkCounts(facts)).toEqual({ no_subject: 2, outside_grades: 2, duplicate: 2, test: 0 })
    expect(groupFacts(facts).map((g) => g.group)).toEqual(['mathematics', 'pre_primary', 'unclassified'])
  })
  it('skips the outside-grade check until the school grades load', () => {
    expect(courseFacts([course('a', 'Algebra I', ['06'])], [])[0].checks).not.toContain('outside_grades')
  })
})

describe('creditHours', () => {
  it('pre-primary is not credit-bearing', () => {
    expect(creditHours(course('a', 'ECD program', ['ECD'], { credits: 3 }))).toBeNull()
    expect(creditHours(course('b', 'Maths', ['4'], { credits: 4 }))).toBe(4)
    expect(creditHours(course('c', 'Maths', ['4'], { credits: null }))).toBeNull()
  })
})

describe('grade map', () => {
  it('fills Our Surroundings in Grades 1–3 and Social Studies after', () => {
    const soc = course('a', 'Social Studies', ['3', '4'], { academicSubject: 'social_studies' })
    expect(subjectColumn(soc, '3')).toBe('surr')
    expect(subjectColumn(soc, '4')).toBe('soc')
    expect(subjectColumn(course('b', 'EPH', ['6'], { academicSubject: 'environment_population_health' }), '6')).toBe('hl')
  })
  it('has compulsory subjects only for archetypes with rules', () => {
    expect(compulsoryColumns('PABSON', '12')).toEqual(['nep', 'eng'])
    expect(compulsoryColumns('GENERIC', '4')).toEqual([])
    expect(compulsoryColumns(null, '4')).toEqual([])
  })
  it('marks missing subjects and no-course grades only where students are', () => {
    const rows = gradeRows(
      ['1', '11', '12'],
      [course('m', 'Math Introductory', ['12'], { academicSubject: 'mathematics' })],
      { '1': 13, '12': 8 },
      'PABSON',
    )
    expect(rows[0]).toMatchObject({ code: '1', students: 13, noCourse: true, missing: ['math', 'nep', 'eng', 'surr', 'loc'] })
    expect(rows[1]).toMatchObject({ code: '11', students: 0, noCourse: false, missing: [] })
    expect(rows[2].cells.math).toBe(1)
    expect(rows[2].missing).toEqual(['nep', 'eng'])
  })
})

describe('courses tab', () => {
  const facts = courseFacts(
    [
      course('m', 'Mathematics', ['4', '5'], { academicSubject: 'mathematics' }),
      course('s', 'Middle School Social Studies', ['5', '6'], { academicSubject: 'social_studies' }),
      course('o', 'Opt. Mathematics', ['9', '10'], { academicSubject: 'optional_mathematics' }),
      course('x', 'GB2 smoke course', ['5'], { academicSubject: 'mathematics', isActive: false }),
    ],
    SCHOOL,
  )
  it('shows active courses by default and filters by band, requirement and search', () => {
    expect(filterFacts(facts, {}).map((x) => x.course.courseId)).toEqual(['m', 's', 'o'])
    expect(filterFacts(facts, { band: 'lower' }).map((x) => x.course.courseId)).toEqual(['s'])
    expect(filterFacts(facts, { requirement: 'optional' }).map((x) => x.course.courseId)).toEqual(['o'])
    expect(filterFacts(facts, { query: 'social stud' }).map((x) => x.course.courseId)).toEqual(['s'])
    expect(filterFacts(facts, { status: 'inactive' }).map((x) => x.course.courseId)).toEqual(['x'])
  })
  it('leaves out one filter when asked, for chip counts', () => {
    expect(filterFacts(facts, { band: 'sec', group: 'mathematics' }, 'band').map((x) => x.course.courseId)).toEqual(['m'])
  })
  it('sorts by first grade, by students taught, or by checks', () => {
    const usage = new Map([['o', { students: 29 }]])
    expect(sortFacts(facts, 'subject', usage).map((x) => x.course.courseId)).toEqual(['m', 'x', 's', 'o'])
    expect(sortFacts(facts, 'taught', usage)[0].course.courseId).toBe('o')
    expect(sortFacts(facts, 'attention', usage)[0].course.courseId).toBe('x')
  })
  it('counts grades with an active course', () => {
    expect(gradeCoverage(['4', '5', '6', '11'], facts)).toEqual({ covered: 3, total: 4, uncovered: ['11'] })
  })
})

describe('list groups', () => {
  const facts = courseFacts(
    [
      course('m', 'Mathematics', ['4', '5'], { academicSubject: 'mathematics' }),
      course('s', 'Middle School Social Studies', ['5', '6'], { academicSubject: 'social_studies' }),
      course('o', 'Opt. Mathematics', ['9'], { academicSubject: 'optional_mathematics' }),
      course('x', 'Odd', ['X1']),
    ],
    SCHOOL,
  )
  it('puts a multi-band course under each band and band-less courses last', () => {
    expect(groupFactsBy(facts, 'band').map((g) => [g.key, g.facts.map((x) => x.course.courseId)])).toEqual([
      ['primary', ['m', 's']],
      ['lower', ['s']],
      ['sec', ['o']],
      ['none', ['x']],
    ])
  })
  it('groups by requirement, subject, or not at all', () => {
    expect(groupFactsBy(facts, 'requirement').map((g) => g.key)).toEqual(['compulsory', 'optional'])
    expect(groupFactsBy(facts, 'subject').map((g) => g.key)).toEqual(['mathematics', 'social_studies', 'optional', 'unclassified'])
    expect(groupFactsBy(facts, 'none')).toHaveLength(1)
  })
})

describe('grade map summary', () => {
  it('names how PABSON grades report, nothing for other archetypes', () => {
    expect(reportingLine('ECD', 'PABSON')).toBe('reporting_band')
    expect(reportingLine('NUR', 'PABSON')).toBe('as_ecd')
    expect(reportingLine('K', 'PABSON')).toBe('as_ppc')
    expect(reportingLine('8', 'PABSON')).toBe('basic')
    expect(reportingLine('9', 'PABSON')).toBe('secondary')
    expect(reportingLine('9', 'GENERIC')).toBeNull()
  })
  it('spots a reporting band enabled beside its everyday codes', () => {
    expect(doubleCountsPrePrimary(['ECD', 'PG', '1'], 'PABSON')).toBe(true)
    expect(doubleCountsPrePrimary(['PG', 'NUR', '1'], 'PABSON')).toBe(false)
    expect(doubleCountsPrePrimary(['ECD', 'PG'], 'GENERIC')).toBe(false)
  })
  it('counts grades in use, core coverage and each focus', () => {
    const rows = gradeRows(
      ['ECD', '1', '4', '11', '12'],
      [
        course('e', 'ECD program', ['ECD']),
        course('n', 'Nepali', ['1'], { academicSubject: 'nepali' }),
        course('n12', 'Nepali', ['12'], { academicSubject: 'nepali' }),
        course('e12', 'English', ['12'], { academicSubject: 'english' }),
      ],
      { ECD: 15, '1': 13, '11': 1, '12': 8 },
      'PABSON',
    )
    const s = gradeMapSummary(rows, 'PABSON')
    expect(s).toMatchObject({ withStudents: 4, total: 5, students: 37, withCourse: 3, coreCovered: { full: 1, of: 3 } })
    expect(s.focus).toEqual({ nocourse: 1, gap: 1, empty: 1 })
    expect(s.mostMissing).toEqual({ column: 'eng', grades: 2 })
    expect(rows.filter((r) => matchesGradeFocus(r, 'nocourse')).map((r) => r.code)).toEqual(['11'])
    expect(gradeMapSummary(rows, 'GENERIC').coreCovered).toBeNull()
  })
})
