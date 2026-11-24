import { describe, expect, it } from 'vitest'
import { censusCheck, classListCsv, guardianContactsCsv, latestReturn, movementsBetween, movementsCsv, submissions, yearDigits, type SnapshotLike } from './reports'
import type { StudentLike } from './students'

const snap = (id: string, templateId: string, year: string, status: SnapshotLike['status'], createdAt: string, extra: Partial<SnapshotLike> = {}): SnapshotLike => ({ snapshotId: id, templateId, academicYearBs: year, status, createdAt, ...extra })
const snaps = [
  snap('a', 'I', '2083', 'submitted', '2026-06-07'),
  snap('b', 'I', '2083', 'generated', '2026-07-31', { rowCount: 255 }),
  snap('c', 'II', '2082', 'generated', '2026-09-23'),
  snap('d', 'I', '2083', 'generated', '2026-08-01', { dryRun: true }),
  snap('e', 'II', '2083', 'failed', '2026-10-01'),
]

describe('official returns', () => {
  it('finds the newest real version of a return, failed ones included', () => {
    expect(latestReturn(snaps, 'I', '2083')?.snapshotId).toBe('b')
    expect(latestReturn(snaps, 'II', '2083')?.snapshotId).toBe('e')
    expect(latestReturn(snaps, 'II', '2081')).toBeNull()
  })
  it("lists the year's submissions newest first and marks older versions", () => {
    expect(submissions(snaps, '2083').map((s) => [s.snapshotId, s.superseded])).toEqual([['b', false], ['a', true]])
  })
  it('reads the year digits from a name', () => {
    expect(yearDigits('2083-2084')).toBe('2083')
    expect(yearDigits('Current')).toBeNull()
  })
})

const st = (id: string, first: string, last: string, grade: string, extra: Partial<StudentLike> = {}): StudentLike => ({ studentId: id, firstName: first, lastName: last, currentGradeLevel: grade, status: 'active', studentNumber: `S-${id}`, gender: 'female', ...extra })
const students = [
  st('1', 'Asha', 'Rai', '10', { guardians: [{ firstName: 'Dil', lastName: 'Rai', relationship: 'mother', isPrimary: true }] }),
  st('2', 'Bina', 'Gurung', '2', { guardians: [{ firstName: 'Hari', lastName: 'Gurung', relationship: 'father', phone: '9841000001' }] }),
  st('3', 'Zz', 'Costredesign', '2'),
  st('4', 'Kiran', 'Lama', '5', { status: 'pending' }),
  st('5', 'Old', 'Leaver', '5', { status: 'withdrawn' }),
]

describe('census check', () => {
  it('counts pending admissions and the test records that are enrolled', () => {
    const c = censusCheck(students)
    expect(c.pending).toBe(1)
    expect(c.tests.map((s) => s.studentId)).toEqual(['3'])
  })
})

describe('everyday lists', () => {
  const grade = (g: string) => `Grade ${g}`
  it('writes class lists by grade and by classroom', () => {
    const labels = { headers: ['Group', 'Student', 'ID', 'Gender', 'Grade'] as const, grade, gender: (g?: string) => g ?? '', none: 'No classroom' }
    expect(classListCsv(students, 'grade', new Map(), labels).split('\n')).toEqual(['Group,Student,ID,Gender,Grade', 'Grade 2,Zz Costredesign,S-3,female,Grade 2', 'Grade 2,Bina Gurung,S-2,female,Grade 2', 'Grade 10,Asha Rai,S-1,female,Grade 10'])
    const byRoom = classListCsv(students, 'classroom', new Map([['2', [{ title: 'Class 2 A' }]]]), labels).split('\n')
    expect(byRoom[1]).toBe('Class 2 A,Bina Gurung,S-2,female,Grade 2')
    expect(byRoom.slice(2).every((r) => r.startsWith('No classroom'))).toBe(true)
  })
  it('writes guardian contacts with each guardian\'s own phone only', () => {
    const { csv, withoutPhone } = guardianContactsCsv(students, {
      headers: ['Grade', 'Student', 'Guardian', 'Relationship', 'Phone', 'Primary', 'Restricted'],
      grade,
      relationship: (r) => r,
      primary: 'Primary',
      restricted: 'Yes',
    })
    expect(csv.split('\n')).toEqual(['Grade,Student,Guardian,Relationship,Phone,Primary,Restricted', 'Grade 2,Zz Costredesign,,,,,', 'Grade 2,Bina Gurung,Hari Gurung,father,9841000001,,', 'Grade 10,Asha Rai,Dil Rai,mother,,Primary,'])
    expect(withoutPhone).toBe(1)
  })
  it('flags a restricted guardian and never fills a hidden phone from another contact', () => {
    const restricted = [
      st('7', 'Kiran', 'Thapa', '4', {
        guardians: [
          { firstName: 'Sita', lastName: 'Thapa', relationship: 'mother', isPrimary: true, contactRestricted: true },
          { firstName: 'Ram', lastName: 'Thapa', relationship: 'father', phone: '9841000007', contactRestricted: true },
        ],
      }),
    ]
    const { csv, withoutPhone } = guardianContactsCsv(restricted, {
      headers: ['Grade', 'Student', 'Guardian', 'Relationship', 'Phone', 'Primary', 'Restricted'],
      grade,
      relationship: (r) => r,
      primary: 'Primary',
      restricted: 'Yes',
    })
    expect(csv.split('\n').slice(1)).toEqual(['Grade 4,Kiran Thapa,Sita Thapa,mother,,Primary,Yes', 'Grade 4,Kiran Thapa,Ram Thapa,father,9841000007,,Yes'])
    expect(withoutPhone).toBe(1)
  })
  it('lists joins and leavings between two dates', () => {
    const enr = [
      { enrollmentId: 'e1', studentId: '1', studentName: 'Asha Rai', gradeLevel: '10', status: 'enrolled', enrollmentType: 'transfer', entryDate: '2026-05-07' },
      { enrollmentId: 'e2', studentId: '5', studentName: 'Old Leaver', gradeLevel: '5', status: 'withdrawn', entryDate: '2026-04-14', exitWithdrawDate: '2026-08-01', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Migrated' },
      { enrollmentId: 'e3', studentId: '6', studentName: 'Ram', gradeLevel: '5', status: 'withdrawn', exitWithdrawDate: '2026-12-01', exitWithdrawTypeDescriptor: 'No show' },
    ]
    const rows = movementsBetween(enr, '2026-05-01', '2026-11-18')
    expect(rows.map((m) => [m.date, m.kind, m.name, m.how])).toEqual([['2026-05-07', 'joined', 'Asha Rai', 'transfer_in'], ['2026-08-01', 'left', 'Old Leaver', 'moved']])
    expect(movementsCsv(rows, { headers: ['Date', 'Student', 'Grade', 'Movement', 'How'], kind: (k) => k, grade, how: (m) => m.how, date: (d) => d }).split('\n')[2]).toBe('2026-08-01,Old Leaver,Grade 5,left,moved')
  })
})
