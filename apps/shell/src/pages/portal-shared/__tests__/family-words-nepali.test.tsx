/**
 * Family pages in Nepali: words the translation files already hold must come
 * from them, not from English written into the component.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { AssignmentList } from '../AssignmentList'
import { AttendanceRecordsList } from '../AttendanceRecordsList'
import { GpaHeroSection } from '../GpaHeroSection'
import { GradedItemTimeline } from '../GradedItemTimeline'
import { HeroGreeting } from '../HeroGreeting'
import { PortalAttendanceHero } from '../PortalAttendanceHero'
import { PortalCourseCard } from '../PortalCourseCard'
import { PortalPickupInfo } from '../PortalPickupInfo'
import { PortalWeekTimetable } from '../PortalWeekTimetable'
import { AttendancePatterns } from '../../parent-portal/sections/AttendancePatterns'
import ParentSchedulePage from '../../parent-portal/ParentSchedulePage'

vi.mock('@edforge/date-utils', async () => ({
  ...(await vi.importActual<object>('@edforge/date-utils')),
  useSchoolToday: () => '2026-12-14',
  schoolToday: () => '2026-12-14',
}))

vi.mock('@edforge/abac', async () => ({
  ...(await vi.importActual<object>('@edforge/abac')),
  useAcadFlag: () => false,
}))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (pick: (s: { activeSchoolId: string }) => unknown) => pick({ activeSchoolId: 'school' }),
}))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({}) }))
vi.mock('../../parent-portal/ParentPortalLayout', () => ({
  useParentPortal: () => ({ activeChild: { studentId: 'student', schoolId: 'school', firstName: 'Aarav' } }),
}))
vi.mock('../../../hooks/useStudentSections', () => ({
  useStudentSections: () => ({
    data: [{ sectionId: 's1', courseName: 'Science', courseCode: 'SCI', periodId: '1' }],
    isLoading: false,
  }),
}))
vi.mock('../../../hooks/usePortalBellSchedule', () => ({
  usePortalBellSchedule: () => ({
    data: [
      {
        isDefault: true,
        isActive: true,
        classPeriods: [
          {
            periodNumber: 1,
            classPeriodName: 'First',
            periodType: 'instructional',
            startTime: '10:00',
            endTime: '10:45',
            dayOfWeek: ['monday', 'sunday'],
          },
        ],
      },
    ],
    isLoading: false,
  }),
}))
vi.mock('../../../hooks/usePortalTimetable', () => ({
  usePortalTimetable: () => ({ data: undefined }),
  itemsForStudent: () => [],
}))

beforeAll(async () => {
  await initI18n().changeLanguage('ne')
})

afterAll(async () => {
  await initI18n().changeLanguage('en')
})

const shows = (nepali: string, english: string) => {
  expect(screen.getAllByText(nepali, { exact: false }).length).toBeGreaterThan(0)
  expect(screen.queryByText(english)).toBeNull()
}

describe('family pages in Nepali', () => {
  it('names the attendance tiles', () => {
    render(<PortalAttendanceHero summary={{ totalDays: 45, presentDays: 43, absentDays: 2, lateDays: 0, excusedDays: 0, attendanceRate: 95.5 }} />)
    shows('उपस्थित', 'Present')
    shows('अनुपस्थित', 'Absent')
    shows('ढिलो', 'Late')
    shows('माफी', 'Excused')
  })

  it('says there is no attendance concern', () => {
    render(<AttendancePatterns summary={{ totalDays: 45, presentDays: 43, absentDays: 2, lateDays: 0, excusedDays: 0, attendanceRate: 95.5 }} records={[]} calendarDates={[]} childName="Aarav" />)
    shows('कुनै चिन्ताजनक ढाँचा छैन', 'No concerning patterns')
  })

  it('says attendance records are loading', () => {
    render(<AttendanceRecordsList loading />)
    shows('लोड हुँदैछ...', 'Loading...')
  })

  it('marks a late assignment', () => {
    render(<AssignmentList items={[{ id: 'a1', sectionId: 's1', title: 'Worksheet', type: 'HOMEWORK', dueDate: '2026-12-13', createdAt: '2026-12-01' }]} />)
    shows('म्याद सकिएको', 'Overdue')
  })

  it('says a course is not graded yet', () => {
    render(<PortalCourseCard courseName="Science" />)
    shows('अझै ग्रेड गरिएको छैन', 'Not graded yet')
  })

  it('names credits and courses on the grades head', () => {
    render(<GpaHeroSection childName="Aarav" data={{ grades: [], gpa: { totalCredits: 6 } } as never} />)
    shows('क्रेडिटहरू', 'Credits')
    shows('पाठ्यक्रमहरू', 'Courses')
  })

  it('marks a graded item still waiting', () => {
    render(<GradedItemTimeline grades={[{ gradeId: 'g1', courseName: 'Science', assignments: [{ assignmentId: 'a1', assignmentName: 'Worksheet' }] }] as never} />)
    shows('पर्खिँदै', 'Pending')
  })

  it('greets the student', () => {
    render(<HeroGreeting name="Aarav" />)
    shows('नमस्ते', 'Hi, Aarav.')
  })

  it('names lunch when the bell schedule gives no name', () => {
    render(<PortalPickupInfo bellSchedules={[{ isDefault: true, isActive: true, classPeriods: [{ periodNumber: 1, periodType: 'lunch', startTime: '12:00', endTime: '12:30' }] }] as never} />)
    shows('खाजा', 'Lunch')
  })

  it('names the weekdays of the timetable', () => {
    render(<PortalWeekTimetable periods={[]} blocks={[]} weekStartDate="2026-12-14" />)
    shows('सोम', 'MON')
    shows('शुक्र', 'FRI')
  })

  it('names the class days and the print button on the schedule page', () => {
    render(<ParentSchedulePage />)
    expect(screen.getByText('सोम, आइत · 10:00 am–10:45 am')).toBeInTheDocument()
    shows('प्रिन्ट', 'Print')
  })
})
