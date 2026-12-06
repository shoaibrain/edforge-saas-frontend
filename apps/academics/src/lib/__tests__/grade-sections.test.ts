import { describe, expect, it } from 'vitest'
import { attendanceByGrade, classesByDay, dayState, gradeSections, namedGrade, sectionLetter, type ClassroomRow } from '../grade-sections'

const row = (over: Partial<ClassroomRow> & { id: string }): ClassroomRow => ({
  title: over.id,
  subject: 'Science',
  identifier: 'A',
  grade: '7',
  teacher: '',
  teacherId: '',
  students: 30,
  recorded: 0,
  meetsToday: true,
  due: true,
  meetsLater: false,
  register: false,
  mine: false,
  ...over,
})
const rank = (g: string) => ['Nursery', '1', '4', '6', '7', '9', '10'].indexOf(g)

describe('sectionLetter', () => {
  it.each([
    ['7B', '7', '', 'B'],
    ['7 B', '7', '', 'B'],
    ['A', '7', '', 'A'],
    ['UKG Section B', 'UKG', '', 'B'],
    ['5 A', '5', '', 'A'],
    ['ECD A', 'ECD', '', 'A'],
    ['Grade 7 - b', '7', '', 'B'],
    ['Science 7 A', '7', 'Science', 'A'],
    ['10', '10', '', ''],
  ])('%s in grade %s → %s', (identifier, grade, subject, letter) => {
    expect(sectionLetter(identifier, grade, subject)).toBe(letter)
  })

  it('does not split a two-digit grade', () => {
    expect(sectionLetter('10A', '1')).toBe('10A')
  })
})

describe('a course over several grades (#777 QA 7c)', () => {
  it('puts each classroom in the grade its identifier names, never the grade read as its letter', () => {
    expect(namedGrade('10 Section A', ['9', '10'])).toBe('10')
    expect(namedGrade('Grade 10 - A', ['9', '10'], '', (g) => [`Grade ${g}`])).toBe('10')
    expect(namedGrade('9A', ['9', '10'])).toBe('9')
    expect(namedGrade('10A', ['1', '10'])).toBe('10')
    // An identifier that names no grade stays in the course's first grade.
    expect(namedGrade('A', ['9', '10'])).toBe('9')
  })

  it('lists "10 A", not "9 10 SECTION A"', () => {
    const sections = gradeSections(
      [
        row({ id: 'en-9a', subject: 'English', grade: '9', grades: ['9', '10'], identifier: '9 Section A' }),
        row({ id: 'en-10a', subject: 'English', grade: '9', grades: ['9', '10'], identifier: '10 Section A' }),
      ],
      rank,
    )
    expect(sections.map((s) => [s.grade, s.letter])).toEqual([
      ['9', 'A'],
      ['10', 'A'],
    ])
  })

  // The grade's display names, as the curriculum labels give them in en and ne.
  const NAMES: Record<string, string[]> = { NUR: ['Nursery', 'नर्सरी'], LKG: ['Lower KG', 'एलकेजी'], UKG: ['Upper KG', 'युकेजी'] }
  it.each([
    ['Nursery A', 'NUR', 'A'],
    ['NUR A', 'NUR', 'A'],
    ['नर्सरी A', 'NUR', 'A'],
    ['Lower KG B', 'LKG', 'B'],
    ['LKG B', 'LKG', 'B'],
    ['एलकेजी B', 'LKG', 'B'],
    ['Upper KG - A', 'UKG', 'A'],
    ['UKG Section A', 'UKG', 'A'],
    ['युकेजी A', 'UKG', 'A'],
  ])('a pre-primary section written with the grade’s name or code: %s in %s → %s', (identifier, grade, letter) => {
    expect(sectionLetter(identifier, grade, '', NAMES[grade])).toBe(letter)
  })

  it('puts a section written with the grade’s name and one written with its code together', () => {
    const out = gradeSections(
      [row({ id: 'n1', grade: 'NUR', identifier: 'Nursery A', subject: 'English' }), row({ id: 'n2', grade: 'NUR', identifier: 'NUR A', subject: 'Maths' })],
      rank,
      (g) => NAMES[g] ?? [],
    )
    expect(out.map((s) => [s.key, s.classroomIds])).toEqual([['NUR|A', ['n1', 'n2']]])
  })
})

describe('dayState', () => {
  it('is taken with any mark, not marked only when due today, and unknown while the day is not read', () => {
    expect(dayState(3, false)).toBe('taken')
    expect(dayState(0, true)).toBe('notTaken')
    expect(dayState(0, false)).toBeNull()
    expect(dayState(null, true)).toBeNull()
    // With the roster size: taken only when every student is marked (S3-02).
    expect(dayState(29, true, 30)).toBe('notTaken')
    expect(dayState(29, false, 30)).toBe('notTaken')
    expect(dayState(30, true, 30)).toBe('taken')
  })
})

describe('gradeSections', () => {
  it('groups subject classrooms of one grade and letter into one section', () => {
    const out = gradeSections(
      [
        row({ id: 'sci-7a', title: 'Science 7A', identifier: '7A', students: 34, recorded: 0 }),
        row({ id: 'math-7a', title: 'Maths 7A', subject: 'Maths', identifier: 'A', students: 35, recorded: 35 }),
        row({ id: 'sci-7b', title: 'Science 7B', identifier: '7B', students: 30, recorded: 0 }),
      ],
      rank,
    )
    expect(out.map((s) => s.key)).toEqual(['7|A', '7|B'])
    expect(out[0].classroomIds).toEqual(['math-7a', 'sci-7a'])
    const a = out[0]
    // Seats are not summed: the fullest classroom is the section's size.
    expect(a.students).toBe(35)
    expect(a.recorded).toBe(35)
    expect(a.today).toBe('taken')
    // A tap opens the classroom holding today's marks.
    expect(a.openId).toBe('math-7a')
    expect(out[1].today).toBe('notTaken')
  })

  it('is taken only once every student is marked (S3-02)', () => {
    const [s] = gradeSections([row({ id: 'math-7a', identifier: 'A', students: 35, recorded: 33 })], rank)
    expect(s.today).toBe('notTaken')
  })

  it('opens the register classroom and names its teacher as class teacher', () => {
    const [s] = gradeSections(
      [
        row({ id: 'sci', title: 'Science 7A', teacher: 'Teacher One', teacherId: 's1' }),
        row({ id: 'reg', title: 'Class 7A', teacher: 'Teacher Two', teacherId: 's2', register: true }),
      ],
      rank,
    )
    expect(s.openId).toBe('reg')
    expect(s.classTeacher).toBe('Teacher Two')
    expect(s.classTeacherId).toBe('s2')
    expect(s.teachers).toEqual(['Teacher Two', 'Teacher One'])
  })

  it('names a class teacher only when one teacher takes every classroom', () => {
    const one = gradeSections([row({ id: 'a', teacher: 'Teacher One', teacherId: 's1' }), row({ id: 'b', teacher: 'Teacher One', teacherId: 's1' })], rank)
    expect(one[0].classTeacher).toBe('Teacher One')
    expect(one[0].classTeacherId).toBe('s1')
    const two = gradeSections([row({ id: 'a', teacher: 'Teacher One', teacherId: 's1' }), row({ id: 'b', teacher: 'Teacher Two', teacherId: 's2' })], rank)
    expect(two[0].classTeacher).toBeNull()
    expect(two[0].classTeacherId).toBeNull()
    // No teacher on record is not a class teacher.
    expect(gradeSections([row({ id: 'a' })], rank)[0].classTeacherId).toBeNull()
  })

  it('keeps a classroom with no grade on its own, after the grades', () => {
    const out = gradeSections([row({ id: 'club', title: 'Art club', grade: '' }), row({ id: 'n', grade: 'Nursery', identifier: 'A' })], rank)
    expect(out.map((s) => s.title ?? `${s.grade} ${s.letter}`)).toEqual(['Nursery A', 'Art club'])
  })

  it('is unknown while the day is not read', () => {
    const [s] = gradeSections([row({ id: 'a', recorded: null })], rank)
    expect(s.recorded).toBeNull()
    expect(s.today).toBeNull()
  })

  it('splits by what needs doing', () => {
    const sections = gradeSections(
      [
        row({ id: 'a', identifier: 'A', recorded: 30 }),
        row({ id: 'b', identifier: 'B', recorded: 0 }),
        row({ id: 'c', identifier: 'C', recorded: 0, meetsToday: true, due: false }),
      ],
      rank,
    )
    const day = classesByDay(sections)
    expect(day.notMarked.map((s) => s.letter)).toEqual(['B'])
    expect(day.marked.map((s) => s.letter)).toEqual(['A'])
    expect(day.other.map((s) => s.letter)).toEqual(['C'])
  })
})

describe('who attended, per grade section (#1612 B5)', () => {
  it('is the count of the classroom holding the section’s marks, never a sum over its classrooms', () => {
    const [s] = gradeSections(
      [
        row({ id: 'sci', title: 'Science 7A', recorded: 34, present: 33 }),
        row({ id: 'math', title: 'Maths 7A', subject: 'Maths', recorded: 20, present: 19 }),
        row({ id: 'art', title: 'Art 7A', subject: 'Art', recorded: 0, present: 0 }),
      ],
      rank,
    )
    expect(s.recorded).toBe(34)
    expect(s.present).toBe(33)
  })

  it('is left out when the overview does not count who attended, or nothing is marked', () => {
    expect(gradeSections([row({ id: 'a', recorded: 30 })], rank)[0].present).toBeUndefined()
    expect(gradeSections([row({ id: 'a', recorded: 0, present: 0 })], rank)[0].present).toBeUndefined()
    expect(gradeSections([row({ id: 'a', recorded: null })], rank)[0].present).toBeUndefined()
  })
})

describe('the policy the overview names (#1611 T-1)', () => {
  // Grade 7 A: Science marked, Maths due today and not marked yet; Art not due.
  const rows = [
    row({ id: 'sci', title: 'Science 7A', recorded: 30 }),
    row({ id: 'math', title: 'Maths 7A', subject: 'Maths', recorded: 0 }),
    row({ id: 'art', title: 'Art 7A', subject: 'Art', recorded: 0, due: false }),
  ]

  it('marks a section once any classroom has marks when there is no policy, or a once-a-day one', () => {
    expect(gradeSections(rows, rank)[0].today).toBe('taken')
    expect(gradeSections(rows, rank, undefined, 'daily_presence')[0].today).toBe('taken')
  })

  it('keeps a section not marked while a classroom due today has none, under a per-classroom policy', () => {
    const [s] = gradeSections(rows, rank, undefined, 'per_section_granular')
    expect(s.today).toBe('notTaken')
    expect(s.recorded).toBe(30)
    // A classroom not due today owes nothing.
    const done = gradeSections([rows[0], rows[2]], rank, undefined, 'per_section_granular')
    expect(done[0].today).toBe('taken')
  })

  it('is still unknown while the day is not read, whatever the policy', () => {
    expect(gradeSections([row({ id: 'a', recorded: null })], rank, undefined, 'per_section_granular')[0].today).toBeNull()
  })
})

describe('attendanceByGrade', () => {
  it('is the share present among the students marked, and "Not marked" with no marks, never 0 %', () => {
    const due = gradeSections([row({ id: 'a', grade: '9', recorded: 0 }), row({ id: 'b', grade: '6', recorded: 0 }), row({ id: 'c', grade: '1', recorded: 0 })], rank)
    const out = attendanceByGrade({
      grades: ['Nursery', '1', '4', '6', '9'],
      enrolled: { Nursery: 20, '1': 30, '4': 25, '6': 35, '9': 33 },
      byGrade: {
        Nursery: { total: 20, present: 19, absent: 1, rate: 95 },
        // Half the grade marked: 10 of 12 present, not 10 of 25.
        '4': { total: 25, present: 10, absent: 2, rate: 40 },
        '6': { total: 35, present: 0, absent: 0, rate: 0 },
      },
      sections: due,
      schoolDay: true,
    })
    expect(out).toEqual([
      { grade: 'Nursery', state: 'rate', rate: 95 },
      { grade: '1', state: 'notTaken' },
      { grade: '4', state: 'rate', rate: 83 },
      { grade: '6', state: 'notTaken' },
      { grade: '9', state: 'notTaken' },
    ])
  })

  it('never rounds a short day up to 100 or a poor one down to 0', () => {
    const out = attendanceByGrade({
      grades: ['1', '4'],
      enrolled: null,
      byGrade: { '1': { total: 300, present: 299, absent: 1, rate: 99 }, '4': { total: 300, present: 1, absent: 299, rate: 0 } },
      sections: [],
      schoolDay: true,
    })
    expect(out.map((g) => (g.state === 'rate' ? g.rate : null))).toEqual([99, 1])
  })

  it('says "Not marked" only for a grade with a section due today; one with nothing due has no figure', () => {
    const out = attendanceByGrade({
      grades: ['4', '6', '9'],
      enrolled: { '4': 25, '6': 35, '9': 33 },
      byGrade: {},
      // Grade 6's only classroom is not due today; grade 4 has no classroom at all.
      sections: gradeSections([row({ id: 'a', grade: '9', recorded: 0 }), row({ id: 'b', grade: '6', recorded: 0, due: false })], rank),
      schoolDay: true,
    })
    expect(out).toEqual([{ grade: '9', state: 'notTaken' }])
  })

  it('says nothing of unmarked grades on a day the school is closed', () => {
    expect(attendanceByGrade({ grades: ['1'], enrolled: { '1': 30 }, byGrade: {}, sections: [], schoolDay: false })).toEqual([])
  })

  it('leaves out a grade whose sections have marks the summary did not count', () => {
    const marked = gradeSections([row({ id: 'a', grade: '9', recorded: 20 })], rank)
    expect(attendanceByGrade({ grades: ['9'], enrolled: { '9': 33 }, byGrade: {}, sections: marked, schoolDay: true })).toEqual([])
  })

  describe('with the summary’s marked count per grade (#1612 B6)', () => {
    it('a grade with marks shows its rate; one with none says "Not marked" even when a section of it has marks', () => {
      // Grade 9's Science classroom has marks, but none counts for the school day.
      const sections = gradeSections([row({ id: 'a', grade: '9', recorded: 20 }), row({ id: 'b', grade: '6', recorded: 0 })], rank)
      const out = attendanceByGrade({
        grades: ['6', '9'],
        enrolled: { '6': 35, '9': 33 },
        byGrade: { '6': { total: 35, present: 30, absent: 2, rate: 86, recordedCount: 32 }, '9': { total: 33, present: 0, absent: 0, rate: 0, recordedCount: 0 } },
        sections,
        schoolDay: true,
      })
      expect(out).toEqual([
        { grade: '6', state: 'rate', rate: 94 },
        { grade: '9', state: 'notTaken' },
      ])
    })

    it('a grade marked with no one present or absent (all excused) has no figure, never "Not marked"', () => {
      const sections = gradeSections([row({ id: 'a', grade: '9', recorded: 0 })], rank)
      const out = attendanceByGrade({ grades: ['9'], enrolled: { '9': 33 }, byGrade: { '9': { total: 33, present: 0, absent: 0, rate: 0, recordedCount: 3 } }, sections, schoolDay: true })
      expect(out).toEqual([])
    })

    it('still says nothing for a grade with no marks that is not due, or on a closed day', () => {
      const notDue = gradeSections([row({ id: 'a', grade: '9', recorded: 0, due: false })], rank)
      const byGrade = { '9': { total: 33, present: 0, absent: 0, rate: 0, recordedCount: 0 } }
      expect(attendanceByGrade({ grades: ['9'], enrolled: { '9': 33 }, byGrade, sections: notDue, schoolDay: true })).toEqual([])
      const due = gradeSections([row({ id: 'a', grade: '9', recorded: 0 })], rank)
      expect(attendanceByGrade({ grades: ['9'], enrolled: { '9': 33 }, byGrade, sections: due, schoolDay: false })).toEqual([])
    })
  })
})
