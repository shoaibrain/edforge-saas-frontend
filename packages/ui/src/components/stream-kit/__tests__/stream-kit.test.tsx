/**
 * Schedule pattern and Stream (SK-5): the now-and-next sentence and bell bar,
 * the Week sheet, each event's real shape, and the states.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, initI18n } from '@edforge/i18n'
import { I18N_RESOURCES } from '@edforge/i18n/resources'
import { UserCheck } from 'lucide-react'
import {
  AbsenceList,
  AttendanceRegister,
  BellBar,
  ComingUp,
  ExamRoutineDays,
  MarksDotPlot,
  MeetingSlots,
  NowNext,
  SchedulePattern,
  StreamCard,
  StreamDay,
  StreamError,
  StreamEvent,
  StreamFrame,
  StreamLoading,
  StreamNoAccess,
  StreamNowLine,
  StreamSystemEvent,
  WeekCourseGrid,
  WeekSheet,
  type ClassPeriod,
  type MeetingDay,
  type RegisterSeat,
} from '..'
import { axeViolations } from '../../../__tests__/axe'

const reduced = vi.hoisted(() => ({ value: false }))
vi.mock('framer-motion', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useReducedMotion: () => reduced.value }))

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
afterEach(async () => {
  cleanup()
  reduced.value = false
  if (i18n.language !== 'en') await i18n.changeLanguage('en')
})

const m = (h: number, min = 0) => h * 60 + min
const PERIODS: ClassPeriod[] = [
  { classPeriodName: 'Period 1', beginMinutes: m(9, 30), endMinutes: m(10, 15), startTimeLabel: '9:30 AM', courseTitle: 'English', staffName: 'Gita Shah' },
  { classPeriodName: 'Period 2', beginMinutes: m(10, 15), endMinutes: m(11), startTimeLabel: '10:15 AM', courseTitle: 'Science', staffName: 'Sita Gurung' },
  { classPeriodName: 'Tiffin', beginMinutes: m(11), endMinutes: m(11, 30), startTimeLabel: '11:00 AM' },
  {
    classPeriodName: 'Period 3', beginMinutes: m(11, 30), endMinutes: m(12, 15), startTimeLabel: '11:30 AM', courseTitle: 'Health and PE', courseShortTitle: 'Health', staffName: 'Sunita Rai',
    substitute: { staffName: 'Bikash Lama', forStaffName: 'Sunita Rai' },
  },
]
const NOW = m(10, 48)
const seats = (away: number[]): RegisterSeat[] =>
  Array.from({ length: 12 }, (_, i) => ({ studentUniqueId: `s${i}`, attendanceEventCategory: away.includes(i) ? 'absent' : 'present' }))

describe('Schedule pattern', () => {
  it('says now and next with the course in bold, and opens the week', async () => {
    const onOpenWeek = vi.fn()
    render(
      <NowNext
        current={{ classPeriodName: 'Period 2', courseTitle: 'Science', staffName: 'Sita Gurung', minutesToBell: 12 }}
        next={{ courseTitle: 'Mathematics', staffName: 'Krishna Yadav' }}
        onOpenWeek={onOpenWeek}
      />,
    )
    expect(screen.getByText('Now')).toBeInTheDocument()
    expect(screen.getByText('Science').tagName).toBe('B')
    expect(screen.getByText(/with Sita Gurung · bell in 12 min/)).toBeInTheDocument()
    expect(screen.getByText('Mathematics').tagName).toBe('B')
    await userEvent.click(screen.getByRole('button', { name: 'Week' }))
    expect(onOpenWeek).toHaveBeenCalledOnce()
  })

  it('writes the minutes in Nepali digits', async () => {
    await i18n.changeLanguage('ne')
    render(<NowNext current={{ classPeriodName: 'दोस्रो घण्टी', courseTitle: 'विज्ञान', staffName: 'सीता गुरुङ', minutesToBell: 12 }} />)
    expect(screen.getByText(/१२ मिनेटमा घण्टी/)).toBeInTheDocument()
  })

  it('takes a family sentence instead of the staff one', () => {
    render(<NowNext sentence={<>Aarav is in <b>Science</b></>} trailing="Home time 4:00 PM" />)
    expect(screen.getByText(/Aarav is in/)).toBeInTheDocument()
    expect(screen.getByText('Home time 4:00 PM')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('draws periods past, current and later, with the now line and the cover', () => {
    const { container } = render(<BellBar classPeriods={PERIODS} nowMinutes={NOW} label="Today: 4 periods" showLabels />)
    expect(screen.getByRole('img', { name: 'Today: 4 periods' })).toBeInTheDocument()
    const states = [...container.querySelectorAll('[data-period]')].map((el) => el.getAttribute('data-state'))
    expect(states).toEqual(['past', 'current', 'later', 'later'])
    expect(screen.getByText('Health')).toHaveTextContent('Health · cover')
    expect(screen.getByText('Tiffin')).toBeInTheDocument()
  })

  it('leaves the labels off when asked (phone) and the now line off outside the day', () => {
    const { container } = render(<BellBar classPeriods={PERIODS} nowMinutes={m(17)} label="Done" showLabels={false} />)
    expect(screen.queryByText('English')).toBeNull()
    expect(container.querySelectorAll('[data-state="past"]')).toHaveLength(4)
  })

  it('fills the current period at once under Reduce Motion', () => {
    reduced.value = true
    const { container } = render(<BellBar classPeriods={PERIODS} nowMinutes={NOW} label="Today" />)
    const fill = container.querySelector('[data-state="current"] i') as HTMLElement
    expect(parseFloat(fill.style.width)).toBeCloseTo((33 / 45) * 100, 0)
  })

  it('is one named region with its exception line', async () => {
    const { container } = render(
      <SchedulePattern classPeriods={PERIODS} nowMinutes={NOW} dayLabel="Today" exception="Sunita Rai is off sick." onOpenWeek={vi.fn()} />,
    )
    expect(screen.getByRole('region', { name: 'Today, period by period' })).toBeInTheDocument()
    expect(screen.getByText('Sunita Rai is off sick.')).toBeInTheDocument()
    expect(await axeViolations(container)).toEqual([])
  })
})

describe('Week sheet', () => {
  it("lists today's periods with the cover and the current one, then the courses by day", async () => {
    render(
      <WeekSheet
        open
        onClose={vi.fn()}
        title="Grade 7 B, week by week"
        summary="44 periods a week."
        todayTitle="Today, Wednesday 1 Poush"
        classPeriods={PERIODS}
        nowMinutes={NOW}
        courses={[{ courseTitle: 'Science', staffName: 'Sita Gurung', periodsPerDay: [1, 2, 1] }]}
        days={[{ label: 'Sun' }, { label: 'Mon' }, { label: 'Tue', isToday: true }]}
      />,
    )
    const dialog = screen.getByRole('dialog', { name: 'Grade 7 B, week by week' })
    const current = within(dialog).getAllByRole('listitem').find((li) => li.getAttribute('aria-current') === 'time')
    expect(current).toHaveTextContent('Science')
    expect(current).toHaveTextContent('now')
    expect(within(dialog).getByText('Bikash Lama, covering for Sunita Rai')).toBeInTheDocument()
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3)
    expect(within(dialog).getByRole('cell', { name: '2 periods' })).toBeInTheDocument()
    expect(within(dialog).getByRole('columnheader', { name: 'Tue' })).toHaveAttribute('aria-current', 'date')
    expect(within(dialog).getByRole('cell', { name: '4' })).toBeInTheDocument()
    for (const header of within(dialog).getAllByRole('columnheader')) expect(header).not.toHaveAccessibleName('')
    await act(async () => {})
  })
})

describe('Week sheet on a phone', () => {
  it('lets the keyboard reach and scroll the week inside the sheet', async () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ ...real(q), matches: q.includes('max-width: 767px') })) as typeof window.matchMedia
    try {
      render(
        <WeekSheet
          open
          onClose={vi.fn()}
          title="Grade 7 B, week by week"
          summary="44 periods a week."
          todayTitle="Today, Wednesday 1 Poush"
          classPeriods={PERIODS}
          nowMinutes={NOW}
          courses={[{ courseTitle: 'Science', staffName: 'Sita Gurung', periodsPerDay: [1, 2, 1] }]}
          days={[{ label: 'Sun' }, { label: 'Mon' }, { label: 'Tue', isToday: true }]}
        />,
      )
      expect(screen.getByRole('region', { name: 'Grade 7 B, week by week' })).toHaveAttribute('tabindex', '0')
    } finally {
      window.matchMedia = real
    }
    await act(async () => {})
  })
})

describe('Week course grid', () => {
  it('names every column header, with and without the teacher faces', async () => {
    for (const lite of [false, true]) {
      const { container, unmount } = render(
        <WeekCourseGrid
          lite={lite}
          courses={[{ courseTitle: 'Science', staffName: 'Sita Gurung', periodsPerDay: [1, 2, 1] }]}
          days={[{ label: 'Sun' }, { label: 'Mon' }, { label: 'Tue', isToday: true }]}
        />,
      )
      const headers = screen.getAllByRole('columnheader')
      expect(headers).toHaveLength(5)
      for (const header of headers) expect(header).not.toHaveAccessibleName('')
      expect(await axeViolations(container)).toEqual([])
      unmount()
    }
  })
})

describe('Stream', () => {
  it('shows at most three coming-up rows, a warning in words, and the one line', () => {
    render(
      <ComingUp
        title="Coming up in Poush"
        items={[1, 2, 3, 4].map((d) => ({ id: `i${d}`, day: d, weekday: 'Fri', title: `Item ${d}`, detail: d === 1 ? "You haven't booked a time yet" : 'Detail', tone: d === 1 ? ('warning' as const) : undefined }))}
        footnote="Also: no school on Wednesday 15 Poush."
      />,
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByText('Item 4')).toBeNull()
    expect(screen.getByText("You haven't booked a time yet")).toBeInTheDocument()
    expect(screen.getByText('Also: no school on Wednesday 15 Poush.')).toBeInTheDocument()
  })

  it('draws the register with the absent as rings and names them with why', async () => {
    const onMessage = vi.fn()
    const { container } = render(
      <StreamSystemEvent icon={UserCheck} head={<>Attendance · <b>10 of 12</b> here</>} detail="Taken by Sita Gurung">
        <AttendanceRegister seats={seats([3, 7])} label="10 of 12 here; 2 away" />
        <AbsenceList
          absences={[
            { studentUniqueId: 's3', name: 'Bibek Tamang', attendanceEventReason: 'No word from home.', tone: 'warning', action: { label: 'Message parents', onSelect: onMessage } },
            { studentUniqueId: 's7', name: 'Nisha Rai', attendanceEventReason: 'Fever.' },
          ]}
        />
      </StreamSystemEvent>,
    )
    expect(screen.getByRole('img', { name: '10 of 12 here; 2 away' })).toBeInTheDocument()
    expect(container.querySelectorAll('[data-seat="absent"]')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Message parents' }))
    expect(onMessage).toHaveBeenCalledOnce()
    expect(await axeViolations(container)).toEqual([])
  })

  it('plots every mark, flags those below the pass mark and the reader’s own', () => {
    const marks = [16, 15, 6, 12, 7, 14].map((pointsEarned, i) => ({ studentUniqueId: `s${i}`, pointsEarned, isMine: i === 0 }))
    const { container } = render(
      <MarksDotPlot marks={marks} maxPoints={20} passMark={8} average={11.7} averageLabel="average 11.7" passLabel="pass 8" mineLabel="Aarav, 16" label="6 marks out of 20" />,
    )
    expect(screen.getByRole('img', { name: '6 marks out of 20' })).toBeInTheDocument()
    expect(container.querySelectorAll('[data-mark="below-pass"]')).toHaveLength(2)
    expect(container.querySelectorAll('[data-mark="mine"]')).toHaveLength(1)
    expect(screen.getByText('pass 8')).toBeInTheDocument()
    expect(screen.getByText('Aarav, 16')).toBeInTheDocument()
  })

  it('shows the exam routine as day chips, a day with no paper marked', async () => {
    const { container } = render(
      <ExamRoutineDays
        label="Exam days"
        days={[
          { id: 'a', weekday: 'Sun', day: 5, title: 'English' },
          { id: 'b', weekday: 'Wed', day: 8, title: 'Revision', noPaper: true },
        ]}
      />,
    )
    const list = screen.getByRole('list', { name: 'Exam days' })
    const items = within(list).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Sun5English')
    expect(items[1]).toHaveAttribute('data-no-paper', 'true')
    expect(list).toHaveAttribute('tabindex', '0')
    expect(await axeViolations(container)).toEqual([])
  })

  it('lets a family book a free slot only', async () => {
    const days: MeetingDay[] = [
      { id: 'thu', label: 'Thu 2', slots: [{ id: '0', state: 'booked', label: 'Thursday 1:00, booked' }, { id: '1', state: 'free', label: 'Thursday 1:10, free' }] },
    ]
    const onBook = vi.fn()
    const { rerender } = render(<MeetingSlots days={days} axis={['1:00', '1:20']} label="Meeting times" />)
    expect(screen.getByRole('button', { name: 'Thursday 1:10, free' })).toBeDisabled()
    rerender(<MeetingSlots days={days} axis={['1:00', '1:20']} label="Meeting times" onBook={onBook} />)
    expect(screen.getByRole('button', { name: 'Thursday 1:00, booked' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Thursday 1:10, free' }))
    expect(onBook).toHaveBeenCalledWith('1')
  })

  it('marks a post saved offline as waiting', () => {
    render(
      <StreamCard waiting author={{ name: 'Sita Gurung', role: 'Science · notice' }}>
        <p>Bring your science copies tomorrow.</p>
      </StreamCard>,
    )
    expect(screen.getByText('Saved on this phone · sends when online')).toBeInTheDocument()
  })

  it('lays out a day with its now line and events, accessibly', async () => {
    const { container } = render(
      <StreamFrame>
        <StreamDay title="Today" date="Wednesday 1 Poush">
          <StreamNowLine timeLabel="10:48" label="Now, 10:48 AM" />
          <StreamEvent timeLabel="10:31 AM">
            <StreamCard author={{ name: 'Sita Gurung', role: 'Science · homework' }} title="Water cycle" />
          </StreamEvent>
        </StreamDay>
      </StreamFrame>,
    )
    expect(screen.getByRole('region', { name: 'Today, Wednesday 1 Poush' })).toBeInTheDocument()
    expect(screen.getByRole('separator', { name: 'Now, 10:48 AM' })).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveTextContent('10:31 AM')
    expect(await axeViolations(container)).toEqual([])
  })
})

describe('States', () => {
  it('loads in the final shape and says so', () => {
    render(<StreamLoading />)
    expect(screen.getByRole('status', { name: 'Loading the stream' })).toHaveAttribute('aria-busy', 'true')
  })

  it('says what failed, that nothing was lost, and tries again', async () => {
    const onRetry = vi.fn()
    render(<StreamError title="Grade 7 B couldn't open" onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing you entered was lost')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('shows one message without access', () => {
    render(<StreamNoAccess what="Class pages are for the class's teachers, students and families" who="Your school admin can give you access." />)
    expect(screen.getByRole('heading', { name: /Class pages are for/ })).toBeInTheDocument()
  })
})

describe('strings', () => {
  it('every streamKit key exists in English and Nepali', () => {
    const keys = (node: unknown, prefix = ''): string[] =>
      node && typeof node === 'object' ? Object.entries(node).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k)) : [prefix]
    const en = keys((I18N_RESOURCES.en.common as Record<string, unknown>).streamKit)
    const ne = keys((I18N_RESOURCES.ne.common as Record<string, unknown>).streamKit)
    expect(en.length).toBeGreaterThan(15)
    expect(ne.sort()).toEqual(en.sort())
  })
})
