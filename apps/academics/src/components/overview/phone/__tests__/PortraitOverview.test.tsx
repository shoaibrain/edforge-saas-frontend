/// <reference types="@testing-library/jest-dom" />
/**
 * Academics on an upright phone (board A1): four tiles that open their
 * places, "Attendance by grade" with a share present over the students marked
 * and "Not marked" (never 0 %) for a grade with a section due and no marks,
 * and the setup row that opens the account sheet. A figure not read yet
 * shows no zero.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import type { GradeSection } from '../../../../lib/grade-sections'
import { LOW_ATTENDANCE_THRESHOLD } from '@edforge/config/attendance'
import { PortraitOverview } from '../PortraitOverview'

const navigate = vi.fn()
const openAccountSheet = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouter: () => ({ buildLocation: (o: { to: string }) => ({ publicHref: `/academics${o.to}` }) }),
}))
vi.mock('@edforge/config/account-sheet', () => ({ openAccountSheet }))
vi.mock('@edforge/abac', async () => ({
  ...(await vi.importActual<object>('@edforge/abac')),
  usePermission: () => true,
  useResourcePermissions: () => ({ view: true, create: true, edit: true, delete: true }),
}))

const section = (over: Partial<GradeSection> & { key: string; grade: string }): GradeSection => ({
  letter: 'A',
  openId: over.key,
  classTeacher: null,
  classTeacherId: null,
  teachers: [],
  classroomIds: [over.key],
  students: 30,
  recorded: 30,
  meetsToday: true,
  due: true,
  meetsLater: true,
  today: 'taken',
  ...over,
})
const classes = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('../../../school/classrooms/usePhoneClasses', () => ({ usePhoneClasses: () => classes.current }))
const overview = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('../../../../hooks/useAcademicsOverview', () => ({ useAcademicsOverview: () => overview.current }))
const exams = vi.hoisted(() => ({ current: undefined as unknown, isLoading: false, isError: false }))
vi.mock('../../../../hooks/useExams', () => ({ useYearExams: () => ({ data: exams.current, isLoading: exams.isLoading, isError: exams.isError }) }))
const coursesFailed = vi.hoisted(() => ({ current: false }))
vi.mock('../../../../hooks/useCourses', () => ({
  useAllSchoolCourses: () => ({
    isLoading: false,
    isError: coursesFailed.current,
    courses: coursesFailed.current ? [] : [
      { courseId: 'm7', courseName: 'Mathematics 7', academicSubject: 'mathematics', gradeLevels: ['7'], isActive: true },
      { courseId: 's7', courseName: 'Science 7', academicSubject: 'science', gradeLevels: ['7'], isActive: true },
      // No subject: one to check.
      { courseId: 'x', courseName: 'Club', gradeLevels: ['7'], isActive: true },
      { courseId: 'old', courseName: 'Old course', academicSubject: 'science', gradeLevels: ['7'], isActive: false },
    ],
  }),
}))
vi.mock('../../../../hooks/useGradeOptions', () => ({ useSchoolEnabledGradeOptions: () => ({ isLoading: false, options: [{ value: '7', label: 'Grade 7' }] }) }))

const READY = [
  section({ key: '6|A', grade: '6' }),
  section({ key: '6|B', grade: '6', letter: 'B', recorded: 0, today: 'notTaken' }),
  section({ key: '9|A', grade: '9', recorded: 0, today: 'notTaken' }),
  section({ key: 'NUR|A', grade: 'NUR' }),
]
const baseClasses = {
  schoolId: 'school-1',
  yearId: 'y1',
  sections: READY,
  dayKnown: true,
  schoolDay: true,
  byGrade: {
    NUR: { total: 20, present: 19, absent: 1, rate: 95 },
    '6': { total: 70, present: 25, absent: 5, rate: 36 },
    '9': { total: 33, present: 0, absent: 0, rate: 0 },
  },
  loading: false,
  yearsLoading: false,
  hasYear: true,
}

describe('Academics overview on an upright phone (A1)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    vi.clearAllMocks()
    setPhone()
    classes.current = baseClasses
    overview.current = { totalEnrolled: 610, enrollmentByGradeLevel: { NUR: 20, '6': 70, '9': 33, '10': 40 }, isLoading: false }
    exams.isLoading = false
    exams.isError = false
    coursesFailed.current = false
    exams.current = {
      items: [
        { examId: 'e1', status: 'closed', resultGenerationStatus: 'generated' },
        { examId: 'e2', status: 'closed', resultGenerationStatus: 'generated' },
        { examId: 'e3', status: 'closed', resultGenerationStatus: 'failed' },
        { examId: 'e4', status: 'published', resultGenerationStatus: 'generated' },
      ],
    }
  })
  afterEach(() => resetViewport())

  describe('the Classes note follows the attendance policy, as Today does (#779 QA)', () => {
    const rows = (registers: string[]) => READY.map((s) => ({ id: s.key, register: registers.includes(s.key) }))
    const note = () => within(screen.getByRole('link', { name: /Classes/ }))

    it('a once-a-day school with no register classroom shows no "not marked" note', () => {
      classes.current = { ...baseClasses, mode: 'daily_presence', rows: rows([]) } as typeof baseClasses
      render(<PortraitOverview />)
      expect(note().getByText('4')).toBeInTheDocument()
      expect(screen.queryByText(/not marked today/)).not.toBeInTheDocument()
      expect(screen.queryByText('All marked today')).not.toBeInTheDocument()
    })

    it('a once-a-day school counts only its register classrooms', () => {
      classes.current = { ...baseClasses, mode: 'daily_presence', rows: rows(['9|A']) } as typeof baseClasses
      render(<PortraitOverview />)
      expect(note().getByText('1 not marked today')).toBeInTheDocument()
    })

    it('a per-section school counts every section due today', () => {
      classes.current = { ...baseClasses, mode: 'per_section_granular', rows: rows([]) } as typeof baseClasses
      render(<PortraitOverview />)
      expect(note().getByText('2 not marked today')).toBeInTheDocument()
    })
  })

  it('shows four tiles that open their places, with what each needs', () => {
    render(<PortraitOverview />)
    const students = screen.getByRole('link', { name: /Students/ })
    expect(students).toHaveAttribute('href', '/academics/students')
    expect(within(students).getByText('610')).toBeInTheDocument()
    // What it counts: this year's enrolments, not the Students list's active records (#777 QA 6a).
    expect(within(students).getByText('enrolled this year')).toBeInTheDocument()
    const classesTile = screen.getByRole('link', { name: /Classes/ })
    expect(classesTile).toHaveAttribute('href', '/academics/classrooms')
    // Grade sections, not subject classrooms.
    expect(within(classesTile).getByText('4')).toBeInTheDocument()
    expect(within(classesTile).getByText('2 not marked today')).toBeInTheDocument()
    const examsTile = screen.getByRole('link', { name: /Exams/ })
    expect(within(examsTile).getByText('2')).toBeInTheDocument()
    expect(within(examsTile).getByText('results ready to publish')).toBeInTheDocument()
    const curriculum = screen.getByRole('link', { name: /Curriculum/ })
    expect(curriculum).toHaveAttribute('href', '/academics/curriculum')
    expect(within(curriculum).getByText('3')).toBeInTheDocument()
    expect(within(curriculum).getByText('courses · 1 to check')).toBeInTheDocument()
  })

  it('reads attendance by grade over the students marked, and "Not marked" where a grade has no marks', () => {
    render(<PortraitOverview />)
    const list = screen.getByRole('region', { name: 'Attendance by grade' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Nursery: 95% present',
      // 25 of the 30 marked, not of the 70 enrolled.
      'Grade 6: 83% present',
      'Grade 9: attendance not marked',
      // Grade 10 has students but no classroom due today: no figure, not "Not marked".
    ])
    expect(within(list).queryByText('0%')).not.toBeInTheDocument()
    expect(within(list).getAllByText('Not marked')).toHaveLength(1)
  })

  it('golds a grade bar below the at-risk line, the same LOW_ATTENDANCE_THRESHOLD (S3-01)', () => {
    expect(LOW_ATTENDANCE_THRESHOLD).toBe(90)
    classes.current = {
      ...baseClasses,
      byGrade: {
        NUR: { total: 20, present: 18, absent: 2, rate: 90, recordedCount: 20 },
        '6': { total: 100, present: 89, absent: 11, rate: 89, recordedCount: 100 },
        '9': { total: 33, present: 0, absent: 0, rate: 0, recordedCount: 0 },
      },
    }
    render(<PortraitOverview />)
    const list = screen.getByRole('region', { name: 'Attendance by grade' })
    const bar = (label: string) => within(list).getByRole('listitem', { name: label }).querySelector('span > span') as HTMLElement
    expect(bar('Nursery: 90% present').className).toContain('crayon-teal')
    expect(bar('Grade 6: 89% present').className).toContain('crayon-gold')
  })

  it('takes which grades are marked from the summary’s count when it has one (#1612 B6)', () => {
    // Grade 9 A's classroom has marks, but none counts for the school day; Nursery's count says it is marked.
    classes.current = {
      ...baseClasses,
      sections: READY.map((s) => (s.key === '9|A' ? { ...s, recorded: 20, today: 'taken' as const } : s)),
      byGrade: {
        NUR: { total: 20, present: 19, absent: 1, rate: 95, recordedCount: 20 },
        '6': { total: 70, present: 25, absent: 5, rate: 36, recordedCount: 30 },
        '9': { total: 33, present: 0, absent: 0, rate: 0, recordedCount: 0 },
      },
    }
    render(<PortraitOverview />)
    const list = screen.getByRole('region', { name: 'Attendance by grade' })
    expect(within(list).getAllByRole('listitem').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Nursery: 95% present',
      'Grade 6: 83% present',
      'Grade 9: attendance not marked',
    ])
  })

  it('without the summary’s count, a grade whose section has marks is not called "Not marked"', () => {
    classes.current = { ...baseClasses, sections: READY.map((s) => (s.key === '9|A' ? { ...s, recorded: 20, today: 'taken' as const } : s)) }
    render(<PortraitOverview />)
    const list = screen.getByRole('region', { name: 'Attendance by grade' })
    expect(within(list).getAllByRole('listitem').map((r) => r.getAttribute('aria-label'))).toEqual(['Nursery: 95% present', 'Grade 6: 83% present'])
  })

  it('says nothing it does not know: no figures before the reads, no grades before the day', () => {
    classes.current = { ...baseClasses, dayKnown: false, loading: true, byGrade: undefined }
    overview.current = { totalEnrolled: null, enrollmentByGradeLevel: null, isLoading: true }
    exams.current = undefined
    exams.isLoading = true
    render(<PortraitOverview />)
    expect(screen.queryByText('0')).not.toBeInTheDocument()
    // Still reading: no dash either.
    expect(screen.queryByText('—')).not.toBeInTheDocument()
    expect(screen.queryByText(/not marked today/)).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Attendance by grade' })).not.toBeInTheDocument()
  })

  it('says a figure it cannot know is not available, rather than waiting for ever', () => {
    // No enrolment:view, or the dashboard and its fallback failed: read, and no figure.
    overview.current = { totalEnrolled: null, enrollmentByGradeLevel: null, isLoading: false }
    // The year's exams were refused.
    exams.current = undefined
    exams.isError = true
    render(<PortraitOverview />)
    for (const name of [/Students/, /Exams/]) {
      const tile = screen.getByRole('link', { name })
      expect(within(tile).getByText('—')).toBeInTheDocument()
      expect(within(tile).getByText('Not available')).toBeInTheDocument()
    }
    expect(within(screen.getByRole('link', { name: /Exams/ })).queryByText(/results ready/)).not.toBeInTheDocument()
  })

  it('never shows 0 for classes or courses it failed to read', () => {
    classes.current = { ...baseClasses, sections: [], error: true }
    coursesFailed.current = true
    render(<PortraitOverview />)
    for (const name of [/Classes/, /Curriculum/]) {
      const tile = screen.getByRole('link', { name })
      expect(within(tile).getByText('—')).toBeInTheDocument()
      expect(within(tile).queryByText('0')).not.toBeInTheDocument()
    }
    expect(screen.queryByText(/0 courses/)).not.toBeInTheDocument()
    expect(screen.queryByText(/marked today/)).not.toBeInTheDocument()
  })

  it('on a day the school is closed, lists no grade as not marked', () => {
    classes.current = { ...baseClasses, schoolDay: false, byGrade: {}, sections: READY.map((s) => ({ ...s, recorded: 0, today: null })) }
    render(<PortraitOverview />)
    expect(screen.queryByText('Not marked')).not.toBeInTheDocument()
    expect(screen.queryByText(/not marked today/)).not.toBeInTheDocument()
  })

  it('writes every figure in Nepali digits in Nepali, whatever digits the browser gives the locale (#777 QA 5)', async () => {
    // The QA phone's number data wrote Latin digits for ne-NP: so must this one.
    const RealNumberFormat = Intl.NumberFormat
    const latin = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (locale?: string | string[], options?: Intl.NumberFormatOptions) {
      return new RealNumberFormat(String(locale).startsWith('ne') ? 'en-US' : locale, options)
    } as never)
    const i18n = initI18n()
    await i18n.changeLanguage('ne')
    try {
      render(<PortraitOverview />)
      expect(within(screen.getByRole('link', { name: /विद्यार्थी/ })).getByText('६१०')).toBeInTheDocument()
      const classesTile = screen.getByRole('link', { name: /कक्षाहरू/ })
      expect(within(classesTile).getByText('४')).toBeInTheDocument()
      expect(within(classesTile).getByText('आज २ कक्षाको हाजिरी बाँकी')).toBeInTheDocument()
      expect(within(screen.getByRole('link', { name: /परीक्षा/ })).getByText('२')).toBeInTheDocument()
      const curriculum = screen.getByRole('link', { name: /पाठ्यक्रम/ })
      expect(within(curriculum).getByText('३')).toBeInTheDocument()
      expect(within(curriculum).getByText('विषय · १ जाँच्नुपर्ने')).toBeInTheDocument()
      expect(screen.getByText('९५%')).toBeInTheDocument()
      expect(document.body.textContent).not.toMatch(/[0-9]/)
    } finally {
      latin.mockRestore()
      await i18n.changeLanguage('en')
    }
  })

  it('opens the account sheet from the setup row', async () => {
    const user = userEvent.setup()
    render(<PortraitOverview />)
    const setup = screen.getByRole('button', { name: 'School year, periods, grades and rooms are set up in Academics › Setup' })
    // The shared SetupRow, as on Finance and People: it says it opens a sheet.
    expect(setup).toHaveAttribute('aria-haspopup', 'dialog')
    await user.click(setup)
    expect(openAccountSheet).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalled()
  })
})
