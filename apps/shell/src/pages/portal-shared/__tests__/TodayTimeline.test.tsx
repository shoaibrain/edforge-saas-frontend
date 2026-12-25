import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'
import type { ShiftProfileResponseDto } from '@edforge/types/scheduling'
import type { StudentSection } from '../../../hooks/useStudentSections'
import { TodayTimeline } from '../TodayTimeline'

const settings = vi.hoisted(() => ({ timezone: 'Asia/Kathmandu', unread: false }))

vi.mock('../../../lib/shell-context', () => ({
  useSettings: () => settings,
}))

const periods = [
  { classPeriodId: 'p1', name: 'Period 1', startTime: '10:00', endTime: '10:45', isAcademic: true, order: 1, periodType: 'instructional' as const },
  { classPeriodId: 'p2', name: 'Period 2', startTime: '10:45', endTime: '11:30', isAcademic: true, order: 2, periodType: 'instructional' as const },
  { classPeriodId: null, name: 'Lunch', startTime: '11:30', endTime: '12:15', isAcademic: false, order: 3, periodType: 'lunch' as const },
  { classPeriodId: 'p4', name: 'Period 4', startTime: '12:15', endTime: '13:00', isAcademic: true, order: 4, periodType: 'instructional' as const },
]

const profile: ShiftProfileResponseDto = {
  date: '2026-12-14',
  classification: 'regular',
  isInstructionalDay: true,
  dayOfWeek: 'Monday',
  reason: 'School day',
  bell: { bellScheduleId: 'bell-1', name: 'Morning shift', dayType: 'regular', source: 'calendar_date', periods },
  gradeLevel: '6',
  gradeBells: [],
}

const sections: StudentSection[] = [
  { sectionId: 's1', sectionName: 'Class 6 A', courseId: 'c1', courseName: 'English', teacherName: 'Anita Rai', room: '8', periodId: 'p1' },
  { sectionId: 's2', sectionName: 'Class 6 A', courseId: 'c2', courseName: 'Science', teacherName: 'Bikash Shah', room: 'Lab 1', periodId: 'p2' },
]

const renderDay = (over: Partial<Parameters<typeof TodayTimeline>[0]> = {}) =>
  render(
    <TodayTimeline
      profile={profile}
      sections={sections}
      now="10:50"
      today="2026-12-14"
      {...over}
    />,
  )

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe("a student's Today (C1)", () => {
  it("lists the classes in the bell's order, with the break and the free period between them", () => {
    renderDay()
    const rows = screen.getAllByRole('listitem')
    expect(rows.map((li) => li.textContent)).toEqual([
      '10:00 – 10:45EnglishAnita Rai · 8Done',
      '10:45 – 11:30ScienceBikash Shah · Lab 1Now',
      '11:30 – 12:15Lunch',
      '12:15 – 13:00Free periodPeriod 4',
    ])
  })

  it("names the shift and where its times came from", () => {
    renderDay()
    expect(
      screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Morning shift · Set for this date'),
    ).toBeInTheDocument()
  })

  it('marks the period on now only', () => {
    renderDay()
    expect(screen.getAllByText('Now')).toHaveLength(1)
  })

  it('shows the next results date when the server gives one, and nothing when it does not', () => {
    const { rerender } = renderDay({ resultDate: '2026-12-17' })
    expect(screen.getByText('Results in 3 days')).toBeInTheDocument()
    rerender(<TodayTimeline profile={profile} sections={sections} now="10:50" today="2026-12-14" />)
    expect(screen.queryByText(/Results/)).not.toBeInTheDocument()
  })

  it("a closed day says the server's reason, not an invented class list", () => {
    renderDay({
      profile: { ...profile, classification: 'holiday', isInstructionalDay: false, reason: 'Bibah Panchami', bell: null },
    })
    expect(screen.getByText('Bibah Panchami')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('a date with no calendar row says there is no timetable, and is not a failure', () => {
    renderDay({ profile: null })
    expect(screen.getByText('No timetable for this day.')).toBeInTheDocument()
  })

  it('a failed read offers a retry', async () => {
    const onRetry = vi.fn()
    renderDay({ profile: null, error: true, onRetry })
    expect(screen.getByText("Couldn't load today's timetable.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('shows the class whose meeting is today, not one that meets on another day', () => {
    renderDay({
      sections: [
        { ...sections[0], meetings: [{ dayOfWeek: 2, classPeriodId: 'p1' }] },
        { ...sections[1], meetings: [{ dayOfWeek: 1, classPeriodId: 'p2' }] },
      ],
    })
    expect(screen.queryByText('English')).not.toBeInTheDocument()
    expect(screen.getByText('Science')).toBeInTheDocument()
  })
})

describe('a day when the school settings cannot be read', () => {
  it('lists the periods with no clock time, and none done or on now', () => {
    settings.unread = true
    renderDay()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'EnglishAnita Rai · 8',
      'ScienceBikash Shah · Lab 1',
      'Lunch',
      'Free periodPeriod 4',
    ])
    settings.unread = false
  })
})
