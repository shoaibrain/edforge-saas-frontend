import { describe, expect, it } from 'vitest'
import {
  classroomsToCsv,
  filterClassrooms,
  gradeChips,
  gradesLabel,
  groupClassrooms,
  marksText,
  marksTotals,
  matchesTodayPreset,
  seatsSummary,
  sortClassrooms,
  studentsMarkedToday,
  todaySummary,
  type ClassroomRow,
} from './classrooms'
import type { ClassroomMarks } from './marks'

const t = (key: string, v: Record<string, unknown> = {}) => {
  const map: Record<string, string> = {
    'school.grade.one': `Grade ${v.grade}`,
    'school.grade.many': `Grades ${v.grades}`,
    'school.marks.none': 'No marks yet',
    'school.marks.withBlanks': `${v.avg} · ${v.count} blank`,
    'school.marks.blanksOnly': `${v.count} blank`,
    'school.marks.notJudged': `${v.avg} · not pass/fail`,
  }
  return map[key] ?? key
}

function marks(p: Partial<ClassroomMarks> = {}): ClassroomMarks {
  return { assessments: 1, entered: 5, cells: 5, blanks: 0, classAverage: 80, graded: 5, belowPass: 0, zeroOnEverything: [], missingCategories: [], status: 'marking', ...p }
}

function row(p: Partial<ClassroomRow> & { id: string }): ClassroomRow {
  return {
    title: p.id,
    courseId: 'c1',
    courseName: 'Math',
    courseCode: 'MATH100',
    grades: ['5'],
    teacherId: 'ra',
    teacherName: 'Ramesh Adhikari',
    coTeacherIds: [],
    enrolled: 15,
    max: 30,
    isActive: true,
    period: null,
    room: null,
    today: { state: 'taken', recorded: 15, total: 15 },
    marks: marks(),
    prePrimary: false,
    hasMeetings: true,
    ...p,
  }
}

const rows: ClassroomRow[] = [
  row({ id: 'ukg', title: 'World Around Us', grades: ['UKG'], prePrimary: true, enrolled: 17, courseId: 'ecd', courseName: 'ECD program' }),
  row({ id: 'g4', title: 'Social Studies 4B', grades: ['4'], teacherId: 'kk', teacherName: 'Kishor KC', today: { state: 'not_taken', recorded: 0, total: 15 }, marks: marks({ assessments: 0, classAverage: null }) }),
  row({ id: 'g5', title: 'Grade 5 Section B', grades: ['5'], teacherId: 'st', teacherName: 'Sunita Thapa', enrolled: 30, today: { state: 'in_progress', recorded: 12, total: 30 } }),
  row({ id: 'g6', title: 'EPH 6A', grades: ['6'], enrolled: 2, coTeacherIds: ['st'] }),
  row({ id: 'g910', title: 'Opt. Math 9 and 10', grades: ['9', '10'], enrolled: 29 }),
  row({ id: 'old', title: 'Closed 5A', grades: ['5'], isActive: false, marks: null }),
]

describe('filterClassrooms', () => {
  it('shows open classrooms by default and finds by name, course or teacher', () => {
    expect(filterClassrooms(rows, {}).map((r) => r.id)).not.toContain('old')
    expect(filterClassrooms(rows, { status: 'closed' }).map((r) => r.id)).toEqual(['old'])
    expect(filterClassrooms(rows, { query: 'kishor' }).map((r) => r.id)).toEqual(['g4'])
    expect(filterClassrooms(rows, { query: 'ecd' }).map((r) => r.id)).toEqual(['ukg'])
  })

  it('a teacher filter includes the classrooms they co-teach', () => {
    expect(filterClassrooms(rows, { teacherId: 'st' }).map((r) => r.id)).toEqual(['g5', 'g6'])
  })

  it('filters by grade, counting a two-grade classroom under both', () => {
    expect(filterClassrooms(rows, { grade: '9' }).map((r) => r.id)).toEqual(['g910'])
    expect(filterClassrooms(rows, { grade: '10' }).map((r) => r.id)).toEqual(['g910'])
  })

  it('filters by the seat flags', () => {
    expect(filterClassrooms(rows, { focus: 'full' }).map((r) => r.id)).toEqual(['g5'])
    expect(filterClassrooms(rows, { focus: 'low' }).map((r) => r.id)).toEqual(['g6'])
  })

  it('can leave one facet out so its own counts stay whole', () => {
    expect(filterClassrooms(rows, { grade: '4' }, 'grade')).toHaveLength(5)
  })
})

describe('gradeChips', () => {
  it('lists grades in catalog order with a two-grade classroom in both', () => {
    expect(gradeChips(filterClassrooms(rows, {}))).toEqual([
      { grade: 'UKG', count: 1 },
      { grade: '4', count: 1 },
      { grade: '5', count: 1 },
      { grade: '6', count: 1 },
      { grade: '9', count: 1 },
      { grade: '10', count: 1 },
    ])
  })
})

describe('sortClassrooms', () => {
  const open = filterClassrooms(rows, {})
  it('orders by grade by default', () => {
    expect(sortClassrooms(open, 'grade').map((r) => r.id)).toEqual(['ukg', 'g4', 'g5', 'g6', 'g910'])
  })
  it('puts what needs a look first', () => {
    expect(sortClassrooms(open, 'attention').map((r) => r.id).slice(0, 2)).toEqual(['g5', 'g4'])
  })
  it('sorts by how full, with no-limit classrooms last', () => {
    const withNoLimit = [...open, row({ id: 'nolimit', max: 0 })]
    expect(sortClassrooms(withNoLimit, 'fullest').map((r) => r.id)[0]).toBe('g5')
    expect(sortClassrooms(withNoLimit, 'emptiest').map((r) => r.id)[0]).toBe('g6')
    expect(sortClassrooms(withNoLimit, 'emptiest').at(-1)?.id).toBe('nolimit')
  })
})

describe('groupClassrooms', () => {
  const open = filterClassrooms(rows, {})
  it('groups by teacher of record with seats filled', () => {
    const groups = groupClassrooms(open, 'teacher', 'No course', (g) => g)
    expect(groups.map((g) => [g.label, g.rows.length, g.enrolled])).toEqual([
      ['Kishor KC', 1, 15],
      ['Ramesh Adhikari', 3, 48],
      ['Sunita Thapa', 1, 30],
    ])
  })
  it('groups by grade with a two-grade classroom in both groups', () => {
    const groups = groupClassrooms(open, 'grade', 'No course', (g) => `G${g}`)
    expect(groups.map((g) => g.label)).toEqual(['GUKG', 'G4', 'G5', 'G6', 'G9', 'G10'])
    expect(groups.find((g) => g.label === 'G10')?.rows.map((r) => r.id)).toEqual(['g910'])
  })
  it('one group without groups', () => {
    expect(groupClassrooms(open, 'none', 'No course', (g) => g)).toHaveLength(1)
  })
})

describe('hero totals', () => {
  it('counts open classrooms only and never calls seats students', () => {
    expect(seatsSummary(rows)).toEqual({ enrolled: 93, seats: 150, pct: 62, full: 1, low: 1 })
    expect(todaySummary(rows)).toEqual({ expected: 5, taken: 3, inProgress: 1, notTaken: 1, off: 0 })
    expect(marksTotals(rows)).toEqual({ classrooms: 5, withMarks: 4, loading: false })
  })

  it('leaves classrooms without a seat limit out of the share', () => {
    expect(seatsSummary([row({ id: 'a', max: 0, enrolled: 9 })]).pct).toBeNull()
  })
})

describe('labels', () => {
  it('names one, a run of, or scattered grades', () => {
    expect(gradesLabel(['5'], t)).toBe('Grade 5')
    expect(gradesLabel(['9', '10'], t)).toBe('Grades 9–10')
    expect(gradesLabel(['4', '6'], t)).toBe('Grades 4, 6')
    expect(gradesLabel(['UKG'], t)).toBe('UKG')
  })

  it('says marks in a few words, blanks before pre-primary', () => {
    expect(marksText(row({ id: 'a' }), t)).toEqual({ text: '80%', tone: 'plain' })
    expect(marksText(row({ id: 'a', marks: marks({ blanks: 10, classAverage: 88 }) }), t)).toEqual({ text: '88% · 10 blank', tone: 'warn' })
    expect(marksText(row({ id: 'a', prePrimary: true, marks: marks({ classAverage: 42 }) }), t)).toEqual({ text: '42% · not pass/fail', tone: 'plain' })
    expect(marksText(row({ id: 'a', marks: marks({ assessments: 0 }) }), t).text).toBe('No marks yet')
    expect(marksText(row({ id: 'a', marks: null, isActive: false }), t).text).toBe('—')
  })
})

describe('classroomsToCsv', () => {
  it('writes one line per classroom, named as on screen, quoted where needed', () => {
    const csv = classroomsToCsv([row({ id: 'g5', title: 'Grade 5, Section B' })], {
      headers: ['Classroom', 'Course', 'Code', 'Grades', 'Teacher', 'Students', 'Seat limit', 'Status', 'Today', 'First term'],
      gradeName: (g) => gradesLabel(g, t),
      status: () => 'Active',
      today: () => 'Taken',
      marks: (r) => marksText(r, t).text,
    })
    expect(csv.split('\r\n')).toEqual([
      'Classroom,Course,Code,Grades,Teacher,Students,Seat limit,Status,Today,First term',
      '"Grade 5, Section B",Math,MATH100,Grade 5,Ramesh Adhikari,15,30,Active,Taken,80%',
      '',
    ])
  })
})

describe('today presets (S8-06)', () => {
  const day = [
    row({ id: 'a', today: { state: 'taken', recorded: 30, total: 30 } }),
    row({ id: 'b', today: { state: 'in_progress', recorded: 12, total: 28 } }),
    row({ id: 'c', today: { state: 'not_taken', recorded: 0, total: 25 } }),
    row({ id: 'd', today: { state: 'off', recorded: 0, total: 20 } }),
    row({ id: 'e', isActive: false, today: { state: 'not_taken', recorded: 0, total: 10 } }),
    row({ id: 'f', today: { state: 'not_taken', recorded: 0, total: 0 } }),
  ]

  it('counts a part-marked classroom as not marked, and leaves out closed, empty and off classrooms', () => {
    expect(day.filter((r) => matchesTodayPreset(r, 'marked')).map((r) => r.id)).toEqual(['a'])
    expect(day.filter((r) => matchesTodayPreset(r, 'not_marked')).map((r) => r.id)).toEqual(['b', 'c'])
    expect(day.filter((r) => matchesTodayPreset(r, null))).toHaveLength(6)
  })

  it('counts the students marked of those due today, each classroom capped at its roster', () => {
    expect(studentsMarkedToday([...day, row({ id: 'g', today: { state: 'taken', recorded: 9, total: 8 } })])).toEqual({ marked: 50, enrolled: 91 })
  })
})
