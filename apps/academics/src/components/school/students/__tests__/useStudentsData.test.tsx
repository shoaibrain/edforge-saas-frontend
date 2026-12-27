/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useStudentsData } from '../useStudentsData'

const fetchNextPage = vi.fn()
// A1: each row carries this year's classrooms and its term-to-date attendance rate.
const students = [
  { studentId: 'a', firstName: 'Chandan', lastName: 'Gurung', currentGradeLevel: '6', status: 'active', dateOfBirth: '2015-01-01', guardians: [{ firstName: 'Hari', lastName: 'Gurung', relationship: 'father' }], sections: [{ sectionId: 's1', sectionName: 'Grade 6 A', sectionNumber: 'A' }], attendanceRate: { studentId: 'a', presentDays: 40, recordedDays: 60, rate: 66.7 } },
  { studentId: 'b', firstName: 'Aahil', lastName: 'Ansel', currentGradeLevel: '3', status: 'active', dateOfBirth: '2018-01-01', guardians: [{ firstName: 'Aliman', lastName: 'Ansel', relationship: 'father' }], sections: [], attendanceRate: { studentId: 'b', presentDays: 60, recordedDays: 60, rate: 100 } },
  { studentId: 'c', firstName: 'Liam', lastName: 'Import_49159', currentGradeLevel: '6', status: 'pending', guardians: [], sections: [], attendanceRate: { studentId: 'c', presentDays: 0, recordedDays: 0, rate: null } },
]

vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }) }))
const rosterArgs = vi.fn()
let canViewAttendance = true
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: true }), usePermission: (_action: string, resource: string) => resource === 'scheduling' || canViewAttendance }))
let familiesAllowed = true
let familiesState = { isLoading: false, isError: false, complete: true }
let familyItems: Record<string, unknown>[] = [{ id: 'f1', name: 'Gurung family', primaryContact: { name: 'Hari Gurung', phone: '9841000002' }, memberStudentIds: ['a'], children: [{ studentId: 'a' }], guardians: [] }]
const familiesArgs = vi.fn()
vi.mock('../../../../hooks/useStudents', () => ({
  useStudents: (args: unknown) => {
    rosterArgs(args)
    return { data: { pages: [{ items: students, total: 3 }] }, isLoading: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage, error: null, refetch: vi.fn() }
  },
  useDuplicateCandidates: () => ({
    groups: [{
      confidence: 'high',
      students: [
        { studentId: 'a', firstName: 'Chandan', lastName: 'Gurung', dateOfBirth: '2015-01-01', currentGradeLevel: '6', status: 'active' },
        { studentId: 'x', firstName: 'Chandan', lastName: 'Gurung', dateOfBirth: '2015-01-01', currentGradeLevel: '6', status: 'withdrawn' },
      ],
      pairs: [{ studentIds: ['a', 'x'], confidence: 'high', reasonCodes: ['name_dob_exact'] }],
    }],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  flattenStudentPages: (d: { pages: { items: unknown[] }[] }) => d.pages.flatMap((p) => p.items),
  getTotalFromPages: (d: { pages: { total?: number }[] }) => d.pages[0]?.total,
}))
vi.mock('../../../../hooks/useSchool', () => ({
  useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13' }, isLoading: false }),
  useGradingPeriods: () => ({
    data: [
      { termId: 't1', name: 'First term', startDate: '2026-04-14', endDate: '2026-08-15', sequence: 1, isCurrent: false },
      { termId: 't2', name: 'Second term', startDate: '2026-08-16', endDate: '2026-12-31', sequence: 2, isCurrent: false },
    ],
    isLoading: false,
  }),
}))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2026-12-06' }))
vi.mock('../../../../hooks/useAcademicsOverview', () => ({ useAcademicsOverview: () => ({ todayAttendanceSummary: { present: 2, absent: 1, late: 1, excused: 0, halfDay: 0, totalRecorded: 3, totalStudents: 3 } }) }))
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({ sections: [{ sectionId: 's1' }], isLoading: false }),
  useBulkSectionRosters: () => {
    throw new Error('the Students list reads no rosters (A1)')
  },
}))
vi.mock('../../../../hooks/useFamily', () => ({
  useCanListFamilies: () => familiesAllowed,
  useEveryFamily: (...a: unknown[]) => {
    familiesArgs(...a)
    return { items: familyItems, data: { items: familyItems }, ...familiesState }
  },
}))
vi.mock('@tanstack/react-query', () => ({
  useQueries: () => {
    throw new Error('the Students list reads no family on its own (S4-04)')
  },
}))

describe('useStudentsData', () => {
  it('combines the roster (in name order) with attendance, classrooms, families, duplicate candidates and today', () => {
    const { result } = renderHook(() => useStudentsData('school-1'))
    const d = result.current
    expect(d.students).toHaveLength(3)
    expect(d.total).toBe(3)
    expect(d.yearLabel).toBe('2083')
    expect(d.todayMarks).toEqual({ present: 1, absent: 1, late: 1, marked: 3, total: 3 })
    expect(d.classrooms?.get('a')).toBe(1)
    expect(d.familyOf.get('a')).toEqual({ familyId: 'f1', name: 'Gurung family' })
    expect(d.families).toEqual([{ familyId: 'f1', name: 'Gurung family', contact: { name: 'Hari Gurung', phone: '9841000002' }, studentIds: ['a'] }])
    // Every household, not the server's first 200: the Families tab has no other way to the rest.
    expect(familiesArgs).toHaveBeenCalledWith('school-1', expect.objectContaining({ all: true }))
    expect(rosterArgs).toHaveBeenCalledWith({
      schoolId: 'school-1',
      limit: 500,
      sort: 'name',
      staleTime: 5 * 60 * 1000,
      view: { include: ['sections', 'attendanceRate'], academicYearId: 'y83', termId: 't2' },
      enabled: true,
    })
    expect(d.duplicates.get('a')).toEqual({ otherIds: ['x'], reasons: ['name_dob_exact'], readmitted: true })
    expect(d.duplicatePairs.map((p) => p.key)).toEqual(['a|x'])
    expect(d.checksOf(students[0] as never)).toEqual(['low_attendance', 'duplicate'])
    expect(d.checksOf(students[1] as never)).toEqual(['no_classroom'])
    expect(d.checksOf(students[2] as never)).toEqual(['no_phone', 'test'])
  })

  it('fills the attendance and classroom columns from the one list read (A1)', () => {
    const { result } = renderHook(() => useStudentsData('school-1'))
    const d = result.current
    expect(d.attendanceOn).toBe(true)
    expect([...d.rates]).toEqual([['a', 66.7], ['b', 100]])
    expect(d.rates.has('c')).toBe(false)
    expect(d.classroomsOf.get('a')).toEqual([{ sectionId: 's1', title: 'Grade 6 A' }])
    expect(d.classroomsOf.has('b')).toBe(false)
    expect([...(d.classrooms ?? [])]).toEqual([['a', 1], ['b', 0], ['c', 0]])
    // Low attendance is counted from the rows, term-to-date (Q7): a, under 90 %.
    expect(students.filter((s) => d.checksOf(s as never).includes('low_attendance')).map((s) => s.studentId)).toEqual(['a'])
  })

  it('keeps a real 0 % as a rate and flags it; an unrecorded rate (null) is no rate and no flag (S1-04)', () => {
    students.push({ studentId: 'd', firstName: 'Dipa', lastName: 'Rai', currentGradeLevel: '6', status: 'active', dateOfBirth: '2015-02-02', guardians: [{ firstName: 'Ram', lastName: 'Rai', relationship: 'father' }], sections: [{ sectionId: 's1', sectionName: 'Grade 6 A', sectionNumber: 'A' }], attendanceRate: { studentId: 'd', presentDays: 0, recordedDays: 12, rate: 0 } })
    try {
      const { result } = renderHook(() => useStudentsData('school-1'))
      expect(result.current.rates.get('d')).toBe(0)
      expect(result.current.checksOf(students[3] as never)).toContain('low_attendance')
      expect(result.current.rates.has('c')).toBe(false)
      expect(result.current.checksOf(students[2] as never)).not.toContain('low_attendance')
    } finally {
      students.pop()
    }
  })

  it('asks for the classrooms alone, and shows no attendance, without attendance:view', () => {
    canViewAttendance = false
    rosterArgs.mockClear()
    const { result } = renderHook(() => useStudentsData('school-1'))
    expect(rosterArgs).toHaveBeenLastCalledWith(expect.objectContaining({ view: { include: ['sections'], academicYearId: 'y83', termId: 't2' } }))
    expect(result.current.attendanceOn).toBe(false)
    expect(result.current.rates.size).toBe(0)
    canViewAttendance = true
  })

  it('counts a late student once, as late, not also as present (T-13)', () => {
    const { result } = renderHook(() => useStudentsData('school-1'))
    const marks = result.current.todayMarks
    expect(marks && marks.present + marks.absent + marks.late).toBe(3)
  })

  it.each([
    [{ isLoading: true, isError: false, complete: false }, 'pending'],
    [{ isLoading: false, isError: false, complete: false }, 'pending'],
    [{ isLoading: false, isError: true, complete: false }, 'failed'],
  ])('marks every row %o as %s, so it shows no number', (state, mark) => {
    familiesState = state
    const { result } = renderHook(() => useStudentsData('school-1'))
    expect(result.current.students.map((r) => (r as { familyMarks?: string }).familyMarks)).toEqual(result.current.students.map(() => mark))
    expect(result.current.students.length).toBeGreaterThan(0)
    familiesState = { isLoading: false, isError: false, complete: true }
  })

  it('shows families as off for a role the server refuses the family list', () => {
    familiesAllowed = false
    const { result } = renderHook(() => useStudentsData('school-1'))
    expect(result.current.familiesOn).toBe(false)
    familiesAllowed = true
  })

  it('reads the family members with the family list, not one read per family (NET-2)', () => {
    familyItems = [
      { id: 'f1', name: 'Gurung family', primaryContact: { name: 'Hari Gurung' }, memberStudentIds: ['a', 'c'] },
      { id: 'f2', name: 'Ansel family', primaryContact: { name: 'Aliman Ansel' }, memberStudentIds: [] },
    ]
    const { result } = renderHook(() => useStudentsData('school-1'))
    expect(familiesArgs).toHaveBeenCalledWith('school-1', { enabled: true, staleTime: 5 * 60 * 1000, all: true })
    expect(result.current.families.map((f) => f.studentIds)).toEqual([['a', 'c'], []])
    expect(result.current.familyOf.get('c')).toEqual({ familyId: 'f1', name: 'Gurung family' })
    familyItems = [{ id: 'f1', name: 'Gurung family', primaryContact: { name: 'Hari Gurung', phone: '9841000002' }, memberStudentIds: ['a'], children: [{ studentId: 'a' }], guardians: [] }]
  })

  it('makes no read of its own for a family listed without member ids (S4-04)', () => {
    familyItems = [{ id: 'f1', name: 'Gurung family', primaryContact: { name: 'Hari Gurung' } }]
    const { result } = renderHook(() => useStudentsData('school-1'))
    expect(result.current.families.map((f) => f.studentIds)).toEqual([[]])
    expect(result.current.familyOf.size).toBe(0)
    familyItems = [{ id: 'f1', name: 'Gurung family', primaryContact: { name: 'Hari Gurung', phone: '9841000002' }, memberStudentIds: ['a'], children: [{ studentId: 'a' }], guardians: [] }]
  })
})
