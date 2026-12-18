/**
 * Development only: the review's Grade 7 B on Wednesday 1 Poush 2083, 10:48 AM
 * (design-review academics/classes/classroom-stream.html), as kit props.
 */
import type {
  ClassPeriod,
  ComingUpItem,
  ExamRoutineDay,
  GradebookMark,
  MeetingDay,
  RegisterAbsence,
  RegisterSeat,
  WeekCourse,
  WeekDay,
} from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'

const uuid = (kind: number, i: number) => `00000000-0000-4000-8000-${String(kind * 1000 + i).padStart(12, '0')}`
export const staffPic = (i: number) => avatarUrl('staff', uuid(1, i))
export const studentPic = (i: number) => avatarUrl('student', uuid(2, i))

const m = (h: number, min = 0) => h * 60 + min
export const NOW = m(10, 48)

const SITA = { staffName: 'Sita Gurung', staffAvatarSrc: staffPic(1) }
export const CLASS_PERIODS: ClassPeriod[] = [
  { classPeriodName: 'Period 1', beginMinutes: m(9, 30), endMinutes: m(10, 15), startTimeLabel: '9:30 AM', courseTitle: 'English', staffName: 'Gita Shah', staffAvatarSrc: staffPic(2) },
  { classPeriodName: 'Period 2', beginMinutes: m(10, 15), endMinutes: m(11), startTimeLabel: '10:15 AM', courseTitle: 'Science', ...SITA },
  { classPeriodName: 'Period 3', beginMinutes: m(11), endMinutes: m(11, 45), startTimeLabel: '11:00 AM', courseTitle: 'Mathematics', courseShortTitle: 'Maths', staffName: 'Krishna Yadav', staffAvatarSrc: staffPic(3) },
  { classPeriodName: 'Tiffin', beginMinutes: m(11, 45), endMinutes: m(12, 15), startTimeLabel: '11:45 AM' },
  { classPeriodName: 'Period 4', beginMinutes: m(12, 15), endMinutes: m(13), startTimeLabel: '12:15 PM', courseTitle: 'Nepali', staffName: 'Gita Shah', staffAvatarSrc: staffPic(2) },
  { classPeriodName: 'Period 5', beginMinutes: m(13), endMinutes: m(13, 45), startTimeLabel: '1:00 PM', courseTitle: 'Social studies', courseShortTitle: 'Social', staffName: 'Bishnu Adhikari', staffAvatarSrc: staffPic(4) },
  {
    classPeriodName: 'Period 6', beginMinutes: m(13, 45), endMinutes: m(14, 30), startTimeLabel: '1:45 PM', courseTitle: 'Health and PE', courseShortTitle: 'Health', staffName: 'Sunita Rai', staffAvatarSrc: staffPic(5),
    substitute: { staffName: 'Bikash Lama', staffAvatarSrc: staffPic(6), forStaffName: 'Sunita Rai' },
  },
  { classPeriodName: 'Period 7', beginMinutes: m(14, 30), endMinutes: m(15, 15), startTimeLabel: '2:30 PM', courseTitle: 'Nepali', staffName: 'Gita Shah', staffAvatarSrc: staffPic(2) },
  { classPeriodName: 'Period 8', beginMinutes: m(15, 15), endMinutes: m(16), startTimeLabel: '3:15 PM', courseTitle: 'Games and library', courseShortTitle: 'Games', staffName: 'Dil Karki', staffAvatarSrc: staffPic(7) },
]

export const DAY_LABEL =
  'Grade 7 B today: 8 periods from 9:30 AM to 4:00 PM. Now period 2, Science. Health at 1:45 PM is covered by Bikash Lama.'

export const WEEK_DAYS: WeekDay[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((label, i) => ({ label, isToday: i === 3 }))
export const WEEK_COURSES: WeekCourse[] = [
  { courseTitle: 'English', staffName: 'Gita Shah', staffAvatarSrc: staffPic(2), periodsPerDay: [1, 1, 1, 1, 2, 1] },
  { courseTitle: 'Science', staffName: 'Sita Gurung', staffAvatarSrc: staffPic(1), periodsPerDay: [1, 2, 1, 1, 1, 1] },
  { courseTitle: 'Mathematics', staffName: 'Krishna Yadav', staffAvatarSrc: staffPic(3), periodsPerDay: [2, 1, 2, 1, 1, 1] },
  { courseTitle: 'Nepali', staffName: 'Gita Shah', staffAvatarSrc: staffPic(2), periodsPerDay: [1, 1, 1, 2, 1, 1] },
  { courseTitle: 'Social studies', staffName: 'Bishnu Adhikari', staffAvatarSrc: staffPic(4), periodsPerDay: [1, 1, 1, 1, 2, 0] },
  { courseTitle: 'Computer', staffName: 'Kamal Maharjan', staffAvatarSrc: staffPic(8), periodsPerDay: [1, 0, 1, 0, 1, 0] },
  { courseTitle: 'Health and PE', staffName: 'Sunita Rai', staffAvatarSrc: staffPic(5), periodsPerDay: [1, 1, 0, 1, 0, 0] },
  { courseTitle: 'Games and library', staffName: 'Dil Karki', staffAvatarSrc: staffPic(7), periodsPerDay: [0, 1, 1, 1, 0, 0] },
]

export const COMING_UP: ComingUpItem[] = [
  { id: 'ptm', day: 3, weekday: 'Fri', title: 'Parent-teacher meeting', detail: '1:00 to 4:00 PM · 14 of 36 families booked', href: '#' },
  { id: 'hw', day: 3, weekday: 'Fri', title: 'Water cycle drawing due', detail: 'Science · Sita Gurung', href: '#' },
  { id: 'exam', day: 5, weekday: 'Sun', title: 'Second terminal exam begins', detail: 'English first, 10:00 AM · in 4 days', href: '#' },
]
export const COMING_UP_PARENT: ComingUpItem[] = COMING_UP.map((c) =>
  c.id === 'ptm' ? { ...c, detail: "You haven't booked a time yet", tone: 'warning' } : c,
)
export const COMING_UP_FIRST: ComingUpItem[] = [
  COMING_UP[2],
  { id: 'lhosar', day: 15, weekday: 'Wed', title: 'No school, Tamu Lhosar', detail: 'From the school calendar', href: '#' },
]

const seats = (away: number[]): RegisterSeat[] =>
  Array.from({ length: 36 }, (_, i) => ({ studentUniqueId: uuid(2, i), attendanceEventCategory: away.includes(i) ? 'absent' : 'present' }))
export const REGISTER_TODAY = seats([13, 22])
export const REGISTER_TUE = seats([13])
export const REGISTER_MON = seats([])
export const REGISTER_SUN = seats([13, 29])

export const ABSENCES = (onMessage: () => void): RegisterAbsence[] => [
  {
    studentUniqueId: uuid(2, 13), name: 'Bibek Tamang', avatarSrc: studentPic(13),
    attendanceEventReason: 'No word from home. His third Wednesday away this month.', tone: 'warning',
    action: { label: 'Message parents', onSelect: onMessage },
  },
  { studentUniqueId: uuid(2, 22), name: 'Nisha Rai', avatarSrc: studentPic(22), attendanceEventReason: 'Fever. Her mother wrote at 8:12 AM.' },
]

const SCORES = [16, 15, 14, 13, 12, 18, 11, 14, 17, 9, 13, 15, 6, 12, 14, 16, 10, 9, 13, 15, 19, 12, 14, 11, 5, 13, 17, 15, 12, 14, 16, 7, 13, 15, 11, 7]
export const MARKS = (mine: boolean): GradebookMark[] =>
  SCORES.map((pointsEarned, i) => ({ studentUniqueId: uuid(2, i), pointsEarned, isMine: mine && i === 0 }))
export const AVERAGE = Math.round((SCORES.reduce((a, b) => a + b, 0) / SCORES.length) * 10) / 10

export const ROUTINE: ExamRoutineDay[] = [
  { id: 'd5', weekday: 'Sun', day: 5, title: 'English' },
  { id: 'd6', weekday: 'Mon', day: 6, title: 'Nepali' },
  { id: 'd7', weekday: 'Tue', day: 7, title: 'Maths' },
  { id: 'd8', weekday: 'Wed', day: 8, title: 'Revision', noPaper: true },
  { id: 'd9', weekday: 'Thu', day: 9, title: 'Science' },
  { id: 'd12', weekday: 'Sun', day: 12, title: 'Social' },
]

const BOOKED = [0, 1, 2, 4, 5, 7, 9, 10, 13, 18, 19, 21, 24, 26]
export const MEETING = (mine: number | null): MeetingDay[] =>
  [
    { id: 'thu', label: 'Thu 2', from: 0, day: 'Thursday' },
    { id: 'fri', label: 'Fri 3', from: 18, day: 'Friday' },
  ].map((d) => ({
    id: d.id,
    label: d.label,
    slots: Array.from({ length: 18 }, (_, k) => {
      const i = d.from + k
      const mm = 13 * 60 + k * 10
      const time = `${Math.floor(mm / 60) - 12}:${String(mm % 60).padStart(2, '0')}`
      const state = BOOKED.includes(i) ? 'booked' : mine === i ? 'mine' : 'free'
      return { id: String(i), state, label: `${d.day} ${time}, ${state === 'mine' ? 'yours' : state}` } as const
    }),
  }))

export const ME = { name: 'Sita Gurung', avatarSrc: staffPic(1) }
