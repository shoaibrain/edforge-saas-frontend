/**
 * Ed-Fi shaped inputs for the Schedule pattern and the Stream. Times arrive as
 * minutes after midnight (for geometry) plus a label the page has already
 * formatted in the tenant's locale and calendar; the kit never formats a clock.
 */

/** One `ClassPeriod` of a `BellSchedule`, with the `Section.classPeriods` course in it. */
export interface ClassPeriod {
  classPeriodName: string
  beginMinutes: number
  endMinutes: number
  /** Tenant-formatted start, e.g. "10:15 AM". */
  startTimeLabel: string
  /** The course taught in this period. Absent for a non-instructional period (Tiffin). */
  courseTitle?: string
  /** A shorter course name for the bell bar ("Maths"). */
  courseShortTitle?: string
  /** Teacher of record (`StaffSectionAssociation`). */
  staffName?: string
  staffAvatarSrc?: string
  /** A dated substitute `StaffSectionAssociation` for today. */
  substitute?: { staffName: string; staffAvatarSrc?: string; forStaffName: string }
}

/** One course's periods across the school week, for the Week sheet. */
export interface WeekCourse {
  courseTitle: string
  staffName: string
  staffAvatarSrc?: string
  /** Periods on each school day, in the order of `WeekDay[]`. */
  periodsPerDay: number[]
}

export interface WeekDay {
  /** Short weekday ("Wed"), already localized. */
  label: string
  /** The weekday in full ("Wednesday"), for screen readers. */
  name?: string
  isToday?: boolean
}

/** A person shown on an event: `Staff`, `Student` or `Contact`. */
export interface StreamPerson {
  name: string
  avatarSrc?: string
}

/** One seat in the register: a `StudentSectionAssociation` and today's attendance event. */
export interface RegisterSeat {
  studentUniqueId: string
  /** `AttendanceEventCategoryDescriptor` reduced to what the register draws. */
  attendanceEventCategory: 'present' | 'absent' | 'late' | 'unmarked'
}

/** An absence named in the register, with its `attendanceEventReason`. */
export interface RegisterAbsence extends StreamPerson {
  studentUniqueId: string
  attendanceEventReason: string
  /** Warning when the absence needs someone to act (no word from home). */
  tone?: 'neutral' | 'warning'
  /** With an `href` it is a way to a page: a link, with a chevron. */
  action?: { label: string; onSelect: () => void; href?: string }
}

/** One `StudentGradebookEntry.pointsEarned` on a `GradebookEntry`. */
export interface GradebookMark {
  studentUniqueId: string
  pointsEarned: number
  /** The reader's own child (parent) or self (student). */
  isMine?: boolean
}

/** One sitting of an `Assessment` in the exam routine (EdForge exam-schedule extension). */
export interface ExamRoutineDay {
  id: string
  /** Short weekday, localized. */
  weekday: string
  /** Day of the month in the school's calendar. */
  day: number
  /** The paper ("English"), or what the day is when there is none ("Revision"). */
  title: string
  /** No paper that day. */
  noPaper?: boolean
}

/** A ten-minute parent-teacher meeting slot (EdForge extension, backend #1779). */
export interface MeetingSlot {
  id: string
  state: 'free' | 'booked' | 'mine'
  /** Full label for assistive tech: "Friday 1:20, free". */
  label: string
}

export interface MeetingDay {
  id: string
  label: string
  slots: MeetingSlot[]
}
