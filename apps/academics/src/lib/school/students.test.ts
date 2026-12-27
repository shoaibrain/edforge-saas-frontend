import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STUDENT_STATUS,
  STATUS_FILTERS,
  studentsListModel,
  ageOn,
  attendanceBand,
  checkCounts,
  duplicateGroupsOf,
  duplicateIndex,
  filterStudents,
  groupByFamily,
  groupByGrade,
  pageOfGroups,
  pageOfStudent,
  guardianContactMarker,
  markedElsewhere,
  guardianToShow,
  callablePhone,
  guardianStack,
  looksLikeTest,
  matchesQuery,
  matchesStatus,
  noGuardianPhone,
  primaryGuardian,
  siblingSuggestions,
  statusGroup,
  studentChecks,
  studentsToCsv,
  type GuardianLike,
  type StudentLike,
  showGroupRows,
  statusCounts,
} from './students'

function g(first: string, last: string, rel = 'father', extra: Partial<GuardianLike> = {}): GuardianLike {
  return { firstName: first, lastName: last, relationship: rel, ...extra }
}

function s(id: string, first: string, last: string, grade: string, extra: Partial<StudentLike> = {}): StudentLike {
  return { studentId: id, firstName: first, lastName: last, currentGradeLevel: grade, status: 'active', studentNumber: `ARS-2026-${id}`, dateOfBirth: '2015-08-28', ...extra }
}

describe('status', () => {
  it('groups statuses and defaults to active and pending', () => {
    expect(statusGroup('withdrawn')).toBe('left')
    expect(statusGroup('inactive')).toBe('left')
    expect(statusGroup('pending')).toBe('pending')
    expect(matchesStatus('pending', 'active_pending')).toBe(true)
    expect(matchesStatus('suspended', 'active_pending')).toBe(false)
    expect(matchesStatus('graduated', 'left')).toBe(true)
  })
})

describe('people', () => {
  it('works out age on a day, birthday not yet reached', () => {
    expect(ageOn('2015-08-28', '2026-11-18')).toBe(11)
    expect(ageOn('2015-12-01', '2026-11-18')).toBe(10)
    expect(ageOn(undefined, '2026-11-18')).toBeNull()
  })
  it('puts the primary guardian first in the stack and counts the rest', () => {
    const st = s('1', 'Aastha', 'Gupta', '7', { guardians: [g('Rita', 'Gupta', 'mother'), g('Anil', 'Gupta', 'father', { isPrimary: true }), g('Shyam', 'Gupta', 'uncle'), g('Kamala', 'Gupta', 'grandparent')] })
    expect(primaryGuardian(st)?.firstName).toBe('Anil')
    const stack = guardianStack(st)
    expect(stack.shown.map((x) => x.firstName)).toEqual(['Anil', 'Rita', 'Shyam'])
    expect(stack.more).toBe(1)
  })
  it('says no guardian phone only when it knows', () => {
    expect(noGuardianPhone(s('1', 'A', 'B', '2', { guardians: [] }))).toBe(true)
    expect(noGuardianPhone(s('2', 'A', 'B', '2', { guardians: [g('X', 'B')] }))).toBeNull()
    expect(noGuardianPhone(s('3', 'A', 'B', '2', { guardians: [g('X', 'B', 'father', { hasPhone: false })] }))).toBe(true)
    expect(noGuardianPhone(s('4', 'A', 'B', '2', { guardians: [g('X', 'B', 'father', { phone: '' }), g('Y', 'B', 'mother', { phone: '+977 980-1234567' })] }))).toBe(false)
  })
})

describe('attendance band', () => {
  it('maps rates at the at-risk line, and no records is none (S3-01)', () => {
    expect(attendanceBand(95)).toBe('good')
    expect(attendanceBand(90)).toBe('good')
    expect(attendanceBand(89.9)).toBe('low')
    expect(attendanceBand(67)).toBe('low')
    expect(attendanceBand(undefined)).toBe('none')
  })
})

describe('duplicates and test records', () => {
  it('indexes the server candidates by student, and marks a re-admission when the other record left', () => {
    const d = duplicateIndex([
      {
        confidence: 'high',
        students: [
          { studentId: '257', firstName: 'Priya', lastName: 'Adhikari', dateOfBirth: '2015-08-28', currentGradeLevel: '6', status: 'inactive' },
          { studentId: '267', firstName: 'Priya', lastName: 'Adhikari', dateOfBirth: '2015-08-28', currentGradeLevel: '6', status: 'active' },
          { studentId: '268', firstName: 'Priya', lastName: 'Adhikary', dateOfBirth: '2015-08-28', currentGradeLevel: '6', status: 'active' },
        ],
        pairs: [
          { studentIds: ['257', '267'], confidence: 'high', reasonCodes: ['name_dob_exact'] },
          { studentIds: ['267', '268'], confidence: 'medium', reasonCodes: ['name_dob_similar', 'guardian_phone'] },
        ],
      },
    ])
    expect(d.get('267')).toEqual({ otherIds: ['257', '268'], reasons: ['name_dob_exact', 'name_dob_similar', 'guardian_phone'], readmitted: true })
    expect(d.get('257')).toEqual({ otherIds: ['267'], reasons: ['name_dob_exact'], readmitted: false })
    expect(d.get('268')?.readmitted).toBe(false)
    expect(duplicateIndex([]).size).toBe(0)
  })
  it('reads duplicate groups across pages, skipping a page without items or a malformed group', () => {
    const good = { students: [], pairs: [] } as never
    const pages = [{ items: [good, {} as never, null as never] }, {} as never, { items: null }]
    expect(duplicateGroupsOf(pages)).toEqual([good])
    expect(duplicateGroupsOf(undefined)).toEqual([])
    expect(() => duplicateIndex(duplicateGroupsOf(pages))).not.toThrow()
  })
  it('spots test records by words and the live import patterns', () => {
    expect(looksLikeTest(s('1', 'Zz Costredesign', 'Acceptance', '1'))).toBe(true)
    expect(looksLikeTest(s('2', 'Liam', 'Import_49159', '6'))).toBe(true)
    expect(looksLikeTest(s('3', 'Contessa', 'Reed', '6'))).toBe(false)
  })
})

describe('checks and filters', () => {
  const list = [
    s('a', 'Cole', 'Garner', '6', { guardians: [g('Hari', 'Garner')] }),
    s('b', 'Aahil', 'Ansel', '3', { guardians: [g('Aliman', 'Ansel', 'father', { phone: '9801112223' })] }),
    s('c', 'Liam', 'Import_49159', '6', { status: 'pending', guardians: [] }),
    s('d', 'Old', 'Record', '6', { status: 'withdrawn' }),
  ]
  const ctx = { rates: new Map([['a', 67], ['b', 100]]), classrooms: new Map([['a', 4]]), duplicates: new Map() }
  const checksOf = (x: StudentLike) => studentChecks(x, ctx)
  it('works out each check, only for active students where it matters', () => {
    expect(checksOf(list[0])).toEqual(['low_attendance'])
    expect(checksOf(list[1])).toEqual(['no_classroom'])
    expect(checksOf(list[2])).toEqual(['no_phone', 'test'])
    expect(checkCounts(list, checksOf)).toEqual({ low_attendance: 1, no_classroom: 1, duplicate: 0, no_phone: 2, test: 1 })
  })
  it('filters by status, grade, check and search; skip leaves one out', () => {
    // Active by default (S3-04); pending is a Status option.
    expect(filterStudents(list, {}, checksOf).map((x) => x.studentId)).toEqual(['a', 'b'])
    expect(filterStudents(list, { status: 'active_pending' }, checksOf).map((x) => x.studentId)).toEqual(['a', 'b', 'c'])
    expect(filterStudents(list, { status: 'left' }, checksOf).map((x) => x.studentId)).toEqual(['d'])
    expect(filterStudents(list, { status: 'active_pending', grade: '6', check: 'test' }, checksOf).map((x) => x.studentId)).toEqual(['c'])
    expect(filterStudents(list, { status: 'active_pending', grade: '6', check: 'test' }, checksOf, 'grade').map((x) => x.studentId)).toEqual(['c'])
    expect(filterStudents(list, { grade: '3' }, checksOf, 'grade')).toHaveLength(2)
  })
  it('also shows students the server matched for the search (a guardian phone the list does not carry)', () => {
    expect(filterStudents(list, { query: '9841' }, checksOf)).toHaveLength(0)
    expect(filterStudents(list, { query: '9841', queryMatches: new Set(['a']) }, checksOf).map((x) => x.studentId)).toEqual(['a'])
    expect(filterStudents(list, { query: '9841', queryMatches: new Set(['a']) }, checksOf, 'query')).toHaveLength(2)
  })
  it('finds a student by guardian name or phone digits', () => {
    expect(matchesQuery(list[0], 'hari gar')).toBe(true)
    expect(matchesQuery(list[1], '980-111')).toBe(true)
    expect(matchesQuery(list[1], 'ARS-2026-b')).toBe(true)
    expect(matchesQuery(list[0], '980')).toBe(false)
  })
})

describe('grouping', () => {
  const list = [
    s('1', 'Aastha', 'Gupta', '7'),
    s('2', 'Aman', 'Gupta', '5'),
    s('3', 'Andy', 'Ansel', 'ECD'),
    s('4', 'Bindu', 'Adhikari', '7'),
  ]
  it('groups by grade in school order, keeping the order the server sent inside each', () => {
    const groups = groupByGrade(list)
    expect(groups.map((x) => x.key)).toEqual(['ECD', '5', '7'])
    expect(groups[2].students.map((x) => x.firstName)).toEqual(['Aastha', 'Bindu'])
  })
  it('groups by linked family, never by surname; unlinked last', () => {
    const fam = new Map([['1', { familyId: 'f1', name: 'Gupta family' }], ['2', { familyId: 'f1', name: 'Gupta family' }]])
    const groups = groupByFamily(list, fam)
    expect(groups.map((x) => [x.label, x.students.map((y) => y.studentId)])).toEqual([
      ['Gupta family', ['1', '2']],
      [null, ['3', '4']],
    ])
  })
})

describe('sibling suggestions', () => {
  it('suggests students sharing a guardian phone or the same parents, not already one family, not duplicates', () => {
    const list = [
      s('1', 'Aman', 'Gupta', '5', { guardians: [g('Anil', 'Gupta', 'father', { phone: '9800000007' })] }),
      s('2', 'Aman Kumar', 'Gupta', '9', { guardians: [g('A.', 'Gupta', 'father', { phone: '980-000-0007' })] }),
      s('3', 'Rojina', 'Shrestha', '3', { guardians: [g('Ram', 'Shrestha')] }),
      s('4', 'Seth', 'Shrestha', '6', { guardians: [g('Ram', 'Shrestha')] }),
      s('5', 'Priya', 'Adhikari', '6', { guardians: [g('Mohan', 'Adhikari')] }),
      s('6', 'Bindu', 'Adhikari', '7', { guardians: [g('Sita', 'Adhikari', 'mother')] }),
      s('7', 'Ben', 'Garner', '7', { guardians: [g('Hari', 'Garner'), g('Gita', 'Garner', 'mother')] }),
      s('8', 'Laxmi', 'Garner', '7', { guardians: [g('Shiva', 'Garner'), g('Gita', 'Garner', 'mother')] }),
    ]
    const out = siblingSuggestions(list, new Map(), new Map())
    expect(out).toEqual([
      { studentIds: ['1', '2'], reason: 'phone' },
      { studentIds: ['3', '4'], reason: 'guardian' },
    ])
    expect(siblingSuggestions(list, new Map([['3', { familyId: 'f', name: 'Shrestha' }], ['4', { familyId: 'f', name: 'Shrestha' }]]), new Map())).toHaveLength(1)
    expect(siblingSuggestions(list, new Map(), new Map(), new Set(['1,2']))).toHaveLength(1)
  })
})

describe('csv', () => {
  it('writes one row per student and quotes commas', () => {
    const csv = studentsToCsv([s('1', 'Aastha', 'Gupta, Jr', '7', { guardians: [g('Anil', 'Gupta', 'father', { isPrimary: true })] })], new Map([['1', 92.4]]), {
      headers: ['Student', 'ID', 'Grade', 'Status', 'Guardian', 'Relationship', 'Attendance'],
      status: () => 'Active',
      grade: (c) => `Grade ${c}`,
      relationship: (r) => (r === 'father' ? 'Father' : r),
    })
    expect(csv.split('\n')[1]).toBe('"Aastha Gupta, Jr",ARS-2026-1,Grade 7,Active,Anil Gupta,Father,92%')
  })

  it('neutralises a name a spreadsheet would run as a formula', () => {
    const csv = studentsToCsv([s('1', '=HYPERLINK("http://x")', 'Gupta', '7')], new Map(), {
      headers: ['Student', 'ID', 'Grade', 'Status', 'Guardian', 'Relationship', 'Attendance'],
      status: () => 'Active',
      grade: (c) => `Grade ${c}`,
      relationship: (r) => r,
    })
    expect(csv.split('\n')[1]).toBe(`"'=HYPERLINK(""http://x"") Gupta",ARS-2026-1,Grade 7,Active,,,`)
  })
})

describe('guardian contact marker', () => {
  it('marks a restricted guardian the reader still sees, and contact the reader may not see', () => {
    expect(guardianContactMarker({ phone: '9841000001' })).toBeNull()
    expect(guardianContactMarker({ phone: '9841000001', contactRestricted: true })).toBe('restricted')
    expect(guardianContactMarker({ email: 'a@example.test', contactRestricted: true })).toBe('restricted')
    expect(guardianContactMarker({ contactRestricted: true })).toBe('restricted')
    expect(guardianContactMarker({ contactRestricted: true, contactMasked: true })).toBe('restricted')
    expect(guardianContactMarker({ phone: '*******001', contactMasked: true })).toBe('hidden')
    expect(guardianContactMarker({ contactMasked: false })).toBeNull()
    expect(guardianContactMarker({ phone: '9841000001', contactRestrictedElsewhere: true })).toBe('elsewhere')
    expect(guardianContactMarker({ phone: '9841000001', contactRestrictedElsewhere: true, contactRestricted: true })).toBe('restricted')
    expect(markedElsewhere({ contactRestrictedElsewhere: true })).toBe(true)
    expect(markedElsewhere({})).toBe(false)
  })
})

describe('pageOfGroups (NET-4)', () => {
  const kid = (id: string, grade: string) => ({ studentId: id, firstName: id, lastName: 'Test', currentGradeLevel: grade, status: 'active' })
  const groups = [
    { key: '6', kind: 'grade' as const, label: null, students: Array.from({ length: 70 }, (_, i) => kid(`a${i}`, '6')) },
    { key: '7', kind: 'grade' as const, label: null, students: Array.from({ length: 50 }, (_, i) => kid(`b${i}`, '7')) },
  ]

  it('cuts the grouped list into pages of 25 by default, a group that runs on naming the next page', () => {
    const first = pageOfGroups(groups, 1)
    expect(first).toMatchObject({ page: 1, pages: 5, from: 1, to: 25, total: 120 })
    expect(first.groups.map((g) => [g.key, g.students.length, g.count, g.continuesOn])).toEqual([['6', 25, 70, 2]])
    expect(pageOfGroups(groups, 3, 25).groups.map((g) => [g.key, g.continuesOn])).toEqual([['6', null], ['7', 4]])
  })

  it('cuts the grouped list into pages of 50, the groups keeping their whole counts', () => {
    const first = pageOfGroups(groups, 1, 50)
    expect(first).toMatchObject({ page: 1, pages: 3, from: 1, to: 50, total: 120 })
    expect(first.groups.map((g) => [g.key, g.students.length, g.count])).toEqual([['6', 50, 70]])
    const second = pageOfGroups(groups, 2, 50)
    expect(second.groups.map((g) => [g.key, g.students.length, g.count])).toEqual([['6', 20, 70], ['7', 30, 50]])
    expect(second.groups[1].students[0].studentId).toBe('b0')
  })

  it('clamps the page to the pages there are, and finds the page of a student', () => {
    expect(pageOfGroups(groups, 9, 50)).toMatchObject({ page: 3, from: 101, to: 120 })
    expect(pageOfGroups([], 1)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0, total: 0, groups: [] })
    expect(pageOfStudent(groups, 'a49', 50)).toBe(1)
    expect(pageOfStudent(groups, 'b0', 50)).toBe(2)
    expect(pageOfStudent(groups, 'a25')).toBe(2)
    expect(pageOfStudent(groups, 'nobody')).toBeNull()
  })
})

describe('studentsListModel — one "N active" (S3-04, L-15)', () => {
  const roster = [{ status: 'active' }, { status: 'active' }, { status: 'pending' }, { status: 'suspended' }, { status: 'withdrawn' }]

  it('counts the active students as the headline, whatever the scope', () => {
    expect(studentsListModel(roster)).toEqual({ active: 2, status: 'active', inScope: 2 })
    expect(studentsListModel(roster, 'all')).toEqual({ active: 2, status: 'all', inScope: 5 })
    expect(studentsListModel(roster, 'active_pending').inScope).toBe(3)
  })

  it('defaults to active; the other scopes are Status options', () => {
    expect(DEFAULT_STUDENT_STATUS).toBe('active')
    expect(STATUS_FILTERS[0]).toBe('active')
    expect(STATUS_FILTERS).toEqual(expect.arrayContaining(['pending', 'suspended', 'left', 'active_pending', 'all']))
  })
})

describe('statusCounts and showGroupRows (S8-02)', () => {
  it('counts what each Status choice would show', () => {
    const c = statusCounts([{ status: 'active' }, { status: 'active' }, { status: 'pending' }, { status: 'withdrawn' }, { status: 'graduated' }])
    expect(c).toMatchObject({ active: 2, pending: 1, left: 2, suspended: 0, active_pending: 3, all: 5 })
  })

  it('drops grade group rows under a page of 25, keeps family groups', () => {
    expect(showGroupRows('grade', 24)).toBe(false)
    expect(showGroupRows('grade', 25)).toBe(true)
    expect(showGroupRows('family', 3)).toBe(true)
  })
})

describe('who may be called', () => {
  const mother = { id: 'm', isPrimary: true, contactRestricted: true, phone: '9800000001' }
  const aunt = { id: 'a', phone: null }
  const father = { id: 'f', phone: '9800000002' }

  it('steps past a restricted primary to a guardian with a phone', () => {
    expect(guardianToShow([mother, aunt, father])).toBe(father)
    expect(guardianToShow([mother, aunt])).toBe(aunt)
    expect(guardianToShow([mother])).toBe(mother)
    expect(guardianToShow([father, { ...mother, isPrimary: false }])).toBe(father)
    expect(guardianToShow(undefined)).toBeUndefined()
  })

  it('never gives a restricted number to a Call button', () => {
    expect(callablePhone(mother)).toBeUndefined()
    expect(callablePhone(father)).toBe('9800000002')
    expect(callablePhone(aunt)).toBeUndefined()
  })
})
