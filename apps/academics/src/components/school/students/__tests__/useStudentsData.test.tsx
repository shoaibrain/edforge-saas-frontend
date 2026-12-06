/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useStudentsData } from '../useStudentsData'

const fetchNextPage = vi.fn()
const students = [
  { studentId: 'a', firstName: 'Chandan', lastName: 'Gurung', currentGradeLevel: '6', status: 'active', dateOfBirth: '2015-01-01', guardians: [{ firstName: 'Hari', lastName: 'Gurung', relationship: 'father' }] },
  { studentId: 'b', firstName: 'Aahil', lastName: 'Ansari', currentGradeLevel: '3', status: 'active', dateOfBirth: '2018-01-01', guardians: [{ firstName: 'Aliman', lastName: 'Ansari', relationship: 'father' }] },
  { studentId: 'c', firstName: 'Liam', lastName: 'Import_49159', currentGradeLevel: '6', status: 'pending', guardians: [] },
]

vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'bikram_sambat' } }) }))
const rosterArgs = vi.fn()
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: true }), usePermission: () => true }))
let familiesAllowed = true
let familyItems: Record<string, unknown>[] = [{ id: 'f1', name: 'Gurung family', primaryContact: { name: 'Hari Gurung', phone: '9841000002' } }]
const familiesArgs = vi.fn()
const queriesAsked = vi.fn()
vi.mock('../../../../hooks/useStudents', () => ({
  useStudents: (args: unknown) => {
    rosterArgs(args)
    return { data: { pages: [{ items: students, total: 3 }] }, isLoading: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage }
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
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13' } }) }))
vi.mock('../../../../hooks/useAcademicsOverview', () => ({ useAcademicsOverview: () => ({ todayAttendanceSummary: { present: 2, absent: 1, late: 1, excused: 0, halfDay: 0, totalRecorded: 3, totalStudents: 3 } }) }))
vi.mock('../../../../hooks/useSections', () => ({
  useAllSchoolSections: () => ({ sections: [{ sectionId: 's1' }], isLoading: false }),
  useBulkSectionRosters: () => [{ data: { students: [{ studentId: 'a' }] }, isLoading: false, dataUpdatedAt: 1 }],
}))
vi.mock('../../../../hooks/useFamily', () => ({
  familyKeys: { members: (s: string, f: string) => ['families', s, f] },
  useCanListFamilies: () => familiesAllowed,
  useFamilies: (...a: unknown[]) => {
    familiesArgs(...a)
    return { data: { items: familyItems }, isError: false }
  },
}))
vi.mock('../../gradebook/useStudentRates', () => ({ useStudentRates: () => ({ rates: new Map([['a', 67], ['b', 100]]), isLoading: false }) }))
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: { alerts: [], total: 9 } }),
  useQueries: (o: { queries: unknown[] }) => {
    queriesAsked(o.queries.length)
    return o.queries.map(() => ({ data: { items: [{ studentId: 'a' }] }, dataUpdatedAt: 1 }))
  },
}))

describe('useStudentsData', () => {
  it('combines the roster (in name order) with attendance, classrooms, families, duplicate candidates and today', () => {
    const { result } = renderHook(() => useStudentsData('school-1'))
    const d = result.current
    expect(d.students).toHaveLength(3)
    expect(d.total).toBe(3)
    expect(d.yearLabel).toBe('2083')
    expect(d.lowAttendanceTotal).toBe(9)
    expect(d.todayMarks).toEqual({ present: 1, absent: 1, late: 1, marked: 3, total: 3 })
    expect(d.classrooms?.get('a')).toBe(1)
    expect(d.familyOf.get('a')).toEqual({ familyId: 'f1', name: 'Gurung family' })
    expect(d.families).toEqual([{ familyId: 'f1', name: 'Gurung family', contact: { name: 'Hari Gurung', phone: '9841000002' }, studentIds: ['a'] }])
    expect(rosterArgs).toHaveBeenCalledWith({ schoolId: 'school-1', limit: 200, sort: 'name', staleTime: 5 * 60 * 1000 })
    expect(d.duplicates.get('a')).toEqual({ otherIds: ['x'], reasons: ['name_dob_exact'], readmitted: true })
    expect(d.duplicatePairs.map((p) => p.key)).toEqual(['a|x'])
    expect(d.checksOf(students[0] as never)).toEqual(['low_attendance', 'duplicate'])
    expect(d.checksOf(students[1] as never)).toEqual(['no_classroom'])
    expect(d.checksOf(students[2] as never)).toEqual(['no_phone', 'test'])
  })

  it('counts a late student once, as late, not also as present (T-13)', () => {
    const { result } = renderHook(() => useStudentsData('school-1'))
    const marks = result.current.todayMarks
    expect(marks && marks.present + marks.absent + marks.late).toBe(3)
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
      { id: 'f2', name: 'Ansari family', primaryContact: { name: 'Aliman Ansari' }, memberStudentIds: [] },
    ]
    queriesAsked.mockClear()
    const { result } = renderHook(() => useStudentsData('school-1'))
    expect(familiesArgs).toHaveBeenCalledWith('school-1', { limit: 200, includeMembers: true }, { enabled: true, staleTime: 5 * 60 * 1000 })
    expect(queriesAsked.mock.calls.every(([n]) => n === 0)).toBe(true)
    expect(result.current.families.map((f) => f.studentIds)).toEqual([['a', 'c'], []])
    expect(result.current.familyOf.get('c')).toEqual({ familyId: 'f1', name: 'Gurung family' })
    familyItems = [{ id: 'f1', name: 'Gurung family', primaryContact: { name: 'Hari Gurung', phone: '9841000002' } }]
  })

  it('still reads the members of a family listed without them (an older server)', () => {
    queriesAsked.mockClear()
    renderHook(() => useStudentsData('school-1'))
    expect(queriesAsked).toHaveBeenCalledWith(1)
  })
})
