/// <reference types="@testing-library/jest-dom" />
/**
 * The classroom on a phone held upright (P-5 `classroom`, S11-01): the
 * title and "‹ Classrooms" in the first frame, seeded from the class list (SH-5),
 * the band in place of the grouped rows, and the dock's "Take attendance"
 * only while it may be taken and is not.
 * Every read stays pending unless the test puts it in the cache, so what
 * renders is the first frame.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import { schoolToday } from '@edforge/date-utils'
import type { SectionWave1 } from '../../../types/wave1'
import { sectionKeys } from '../../../hooks/useSections'
import { sectionAttendanceKeys } from '../../../hooks/useSectionAttendance'
import { attendanceKeys } from '../../../hooks/useAttendance'
import { schoolKeys } from '../../../hooks/useSchool'
import { gradeKeys } from '../../../hooks/useGrades'
import { courseKeys } from '../../../hooks/useCourses'
import { ClassroomDetailPage } from '../$sectionId'
import { resetViewport, setDesktop, setLandscapePhone, setPhone } from '../../../../../../test-utils/phone'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const SECTION = '22222222-2222-2222-2222-222222222222'
const YEAR = 'y-2083'
let search: Record<string, unknown> = {}
let canTake = true
let flags: Record<string, boolean> = {}
let canGrade = false
/** When set, reading today's section attendance fails. */
let recordsFail = false

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: SECTION }),
  useNavigate: () => vi.fn(),
  useSearch: () => search,
}))
vi.mock('@edforge/abac', async () => ({
  ...(await vi.importActual<object>('@edforge/abac')),
  useAcadFlag: (flag: string) => flags[flag] ?? false,
  usePermission: (action: string, resource: string) => resource === 'scheduling' || (action === 'view' && resource === 'attendance') || (action === 'create' && resource === 'attendance' && canTake),
  useResourcePermissions: (resource: string) => ({ view: true, create: resource === 'grades' && canGrade, edit: false, delete: false }),
}))
vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolDate: () => ({ format: (day: string) => `day ${day}` }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
// Nothing answers: every read the test does not seed stays pending, unless a test makes today's attendance fail.
vi.mock('../../../lib/api', () => ({
  api: {},
  apiGet: (path: string) => (recordsFail && path === '/academics/section-attendance' ? Promise.reject(new Error('unavailable')) : new Promise(() => {})),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))
vi.mock('../../../components/classrooms/overview/OverviewTab', () => ({ OverviewTab: () => null }))
vi.mock('../../../components/classrooms/classwork/ClassworkTab', () => ({ ClassworkTab: () => null }))
vi.mock('../../../components/classrooms/people/PeopleTab', () => ({ PeopleTab: () => <p>People tab</p> }))
vi.mock('../../../components/classrooms/progress/ProgressTab', () => ({ ProgressTab: () => <p>Progress tab</p> }))

const listed = {
  sectionId: SECTION,
  schoolId: SCHOOL,
  tenantId: 't',
  courseId: 'c-sci',
  courseName: 'Science',
  academicYearId: YEAR,
  sectionNumber: 'B',
  sectionName: 'Class 7 B',
  primaryTeacherId: 'st-1',
  primaryTeacherName: 'Sita Rai',
  maxEnrollment: 40,
  currentEnrollment: 34,
  isActive: true,
  status: 'open',
  meetings: [],
  staff: [],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
} as unknown as SectionWave1

interface Seed {
  list?: boolean
  detail?: SectionWave1
  records?: unknown[]
  recordedToday?: number
  /** Who attended, as the class list's overview counts them (`presentCount`). */
  presentToday?: number
  /** The year's terms (none: marks go to the year), the roster and its marks. */
  marks?: { finals: boolean[] }
  /** The class list's row, when it is not the default one. */
  row?: SectionWave1
  /** The course's grades, as the course list holds them. */
  courseGrades?: string[]
}

function renderPage({ list = true, detail, records, recordedToday, presentToday, marks, row = listed, courseGrades }: Seed = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const today = schoolToday()
  if (list) client.setQueryData(sectionKeys.list({ schoolId: SCHOOL, academicYearId: YEAR }), { pages: [{ items: [row] }], pageParams: [undefined] })
  if (courseGrades) client.setQueryData([...courseKeys.lists(), SCHOOL], { items: [{ courseId: row.courseId, courseName: row.courseName, gradeLevels: courseGrades }] })
  if (detail) client.setQueryData(sectionKeys.detail(SECTION), detail)
  if (records) client.setQueryData(sectionAttendanceKeys.records(SECTION, SCHOOL, today), records)
  if (recordedToday !== undefined) {
    client.setQueryData(attendanceKeys.overview(SCHOOL, YEAR, today), {
      sectionCompletion: { totalSections: 1, sectionsWithAttendance: 0, sections: [{ sectionId: SECTION, sectionNumber: 'B', courseName: 'Science', studentCount: 34, recordedCount: recordedToday, ...(presentToday !== undefined && { presentCount: presentToday }), isComplete: false }] },
    })
  }
  if (marks) {
    const students = marks.finals.map((_, i) => ({ studentId: `s${i}`, studentName: `Student ${i}`, sectionId: SECTION, enrolledAt: '2026-04-14' }))
    client.setQueryData(schoolKeys.gradingPeriods(SCHOOL, YEAR), [])
    client.setQueryData(sectionKeys.roster(SECTION), { sectionId: SECTION, students })
    client.setQueryData(gradeKeys.sectionGrade(SECTION, { schoolId: SCHOOL }), {
      sectionId: SECTION,
      termId: '',
      grades: marks.finals.map((isFinal, i) => ({ studentId: `s${i}`, termId: YEAR, isFinal, assignments: [{ earnedPoints: 8 }] })),
    })
  }
  return render(
    <QueryClientProvider client={client}>
      <ClassroomDetailPage />
    </QueryClientProvider>,
  )
}

const primary = () => getPhoneChrome()?.primaryAction?.label
const secondary = () => getPhoneChrome()?.secondaryAction?.label

/** Every one of the 34 marked. */
const ALL_PRESENT = Array.from({ length: 34 }, (_, i) => ({ studentId: `s${i}`, status: 'present' }))

describe('the classroom held upright: one title rule (L-16, S3-20; was D7 #777 QA 10)', () => {
  beforeEach(() => {
    search = {}
    canTake = true
    flags = {}
    setPhone()
  })
  afterEach(() => resetViewport())

  it('titles the classroom by its name, as every width and back link does, with grade · class teacher below', () => {
    renderPage({ row: { ...listed, courseName: 'Science', sectionName: 'Grade 5 A', sectionNumber: 'A' } as SectionWave1, courseGrades: ['5'] })
    expect(screen.getByRole('heading', { level: 1, name: 'Grade 5 A' })).toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', title: 'Grade 5 A' })
    expect(screen.getByText('Grade 5 · Sita Rai')).toBeInTheDocument()
  })

  it('a classroom without its own name is its course and section; the grade its identifier names leads the subtitle (#1051)', () => {
    renderPage({ row: { ...listed, courseName: 'English', sectionName: '', sectionNumber: '10 A' } as SectionWave1, courseGrades: ['9', '10'] })
    expect(screen.getByRole('heading', { level: 1, name: 'English 10 A' })).toBeInTheDocument()
    expect(screen.getByText('Grade 10 · Sita Rai')).toBeInTheDocument()
  })
})

describe('the classroom held upright: the first frame (SH-5)', () => {
  beforeEach(() => {
    search = {}
    canTake = true
    flags = {}
    setPhone()
  })
  afterEach(() => resetViewport())

  it('shows the title, "‹ Classrooms" and the header from the class list while the classroom loads', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Class 7 B' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Classrooms' })).toBeInTheDocument()
    const band = screen.getByRole('region', { name: 'Science today' })
    expect(within(band).getByText('34 students')).toBeInTheDocument()
    expect(within(band).getByText('Today')).toBeInTheDocument()
    // Nothing read yet: no column is drawn with a made-up figure.
    expect(within(band).queryByText('Attendance today')).not.toBeInTheDocument()
    expect(within(band).queryByText('0')).not.toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', title: 'Class 7 B' })
  })

  it('opened cold, shows the bar and a title placeholder with skeleton rows, never a blank page', () => {
    renderPage({ list: false })
    expect(screen.getByRole('button', { name: 'Classrooms' })).toBeInTheDocument()
    expect(document.querySelector('[data-title-placeholder]')).not.toBeNull()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed' })
  })

  it('a step waits for the classroom itself, not the list row', () => {
    search = { tab: 'progress', mode: 'attendance' }
    renderPage()
    expect(screen.queryByRole('heading', { level: 1, name: 'Class 7 B' })).not.toBeInTheDocument()
    expect(screen.queryByText('Progress tab')).not.toBeInTheDocument()
  })
})

describe('"Take attendance" in the dock', () => {
  beforeEach(() => {
    search = {}
    canTake = true
    flags = {}
    setPhone()
  })
  afterEach(() => resetViewport())

  it('is the primary action when the person may take it and today has no marks', () => {
    renderPage({ detail: listed, records: [] })
    expect(primary()).toBe('Take attendance')
    expect(screen.getByText('Not marked')).toBeInTheDocument()
  })

  it('shows from the class list’s count before today’s marks are read', () => {
    renderPage({ recordedToday: 0 })
    expect(primary()).toBe('Take attendance')
  })

  it('is not offered once today is taken', () => {
    renderPage({ detail: listed, records: ALL_PRESENT })
    expect(primary()).toBeUndefined()
    expect(screen.getByText('Attendance today')).toBeInTheDocument()
    expect(screen.getByText('of 34 present')).toBeInTheDocument()
    expect(screen.getByText('34')).toBeInTheDocument()
  })

  it('is still offered while only part of the class is marked: taken is every student (S3-02)', () => {
    renderPage({ detail: listed, records: [{ studentId: 'a', status: 'present' }] })
    expect(primary()).toBe('Take attendance')
  })

  it('says who attended from the class list’s overview before today’s marks are read (#1612 B5)', () => {
    renderPage({ recordedToday: 34, presentToday: 31 })
    expect(primary()).toBeUndefined()
    expect(screen.getByText('31')).toBeInTheDocument()
    expect(screen.getByText('of 34 present')).toBeInTheDocument()
  })

  it('waits for today’s marks when the overview does not count who attended', () => {
    renderPage({ recordedToday: 34 })
    expect(primary()).toBeUndefined()
    expect(screen.queryByText(/present/)).not.toBeInTheDocument()
  })

  it('is not offered while today is not known yet', () => {
    renderPage()
    expect(primary()).toBeUndefined()
  })

  it('when today’s marks cannot be read, the row stops waiting and the pill is not guessed', async () => {
    recordsFail = true
    try {
      renderPage({ detail: listed })
      // Left out, never guessed: no "Not marked" and no count.
      await new Promise((r) => setTimeout(r, 0))
      expect(screen.queryByText('Attendance today')).not.toBeInTheDocument()
      expect(screen.queryByText('Not marked')).not.toBeInTheDocument()
      expect(primary()).toBeUndefined()
    } finally {
      recordsFail = false
    }
  })

  it('is not offered without permission to take attendance', () => {
    canTake = false
    renderPage({ detail: listed, records: [] })
    expect(primary()).toBeUndefined()
  })

  it('is not offered on a closed classroom', () => {
    flags = { acadSectionClosedLock: true }
    renderPage({ detail: { ...listed, status: 'closed', endDate: '2026-11-20' }, records: [] })
    expect(primary()).toBeUndefined()
  })
})

describe('"Enter marks" in the dock', () => {
  beforeEach(() => {
    search = {}
    canTake = true
    canGrade = true
    flags = {}
    setPhone()
  })
  afterEach(() => {
    canGrade = false
    resetViewport()
  })

  it('is the one secondary circle beside "Take attendance"', () => {
    renderPage({ detail: listed, records: [], marks: { finals: [false, false] } })
    expect(primary()).toBe('Take attendance')
    expect(secondary()).toBe('Enter marks')
    expect(screen.getByText('of 2 entered')).toBeInTheDocument()
    // Every mark is in: the column links to the marks, not to entering more.
    expect(screen.getByRole('link', { name: 'See marks' })).toBeInTheDocument()
  })

  it('takes the pill once attendance is taken, so the dock never shows a lone circle', () => {
    renderPage({ detail: listed, records: ALL_PRESENT, marks: { finals: [false, false] } })
    expect(primary()).toBe('Enter marks')
    expect(secondary()).toBeUndefined()
  })

  it('is not offered once the term is final', () => {
    renderPage({ detail: listed, records: [], marks: { finals: [true, true] } })
    expect(primary()).toBe('Take attendance')
    expect(secondary()).toBeUndefined()
  })

  it('is not offered while the term’s marks load', () => {
    renderPage({ detail: listed, records: [] })
    expect(secondary()).toBeUndefined()
  })

  it('is not offered without permission to record marks', () => {
    canGrade = false
    renderPage({ detail: listed, records: [], marks: { finals: [false] } })
    expect(primary()).toBe('Take attendance')
    expect(secondary()).toBeUndefined()
  })
})

describe('a phone on its side, and other screens', () => {
  afterEach(() => resetViewport())

  it('a phone on its side gets the same pushed classroom: its title and "‹ Classrooms"', () => {
    search = {}
    setLandscapePhone()
    renderPage({ row: { ...listed, courseName: 'Science', sectionName: 'Grade 5 A', sectionNumber: 'A' } as SectionWave1, courseGrades: ['5'] })
    expect(screen.getByRole('heading', { level: 1, name: 'Grade 5 A' })).toBeInTheDocument()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'pushed', title: 'Grade 5 A' })
    expect(screen.getByRole('button', { name: 'Classrooms' })).toBeInTheDocument()
  })

  it('a desktop does not read the class list for the classroom', () => {
    search = {}
    setDesktop()
    renderPage()
    expect(screen.queryByRole('heading', { level: 1, name: 'Class 7 B' })).not.toBeInTheDocument()
  })
})

describe('the band held upright: Students by roll (P-5, S11-01)', () => {
  beforeEach(() => {
    search = {}
    canTake = true
    flags = {}
    setPhone()
  })
  afterEach(() => resetViewport())

  it('lists the first three by roll and links to all of them', () => {
    renderPage({ detail: listed, records: [], marks: { finals: [false, false, false, false] } })
    const panel = screen.getByRole('region', { name: 'Students' })
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3)
    expect(within(panel).getByRole('link', { name: 'All 4' })).toBeInTheDocument()
  })
})
