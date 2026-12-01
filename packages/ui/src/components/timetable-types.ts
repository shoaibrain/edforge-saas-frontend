/**
 * The portal's Mon–Fri timetable shapes. The `WeekTimetable` component that
 * defined them is gone (#717 CAL-0); `PortalWeekTimetable` and the portal
 * schedule pages still build them, and they leave with those in CAL-A2.
 */

export interface TimetableSlot {
  periodNumber: number
  periodName: string
  startTime: string
  endTime: string
  periodType: string
  isAcademic: boolean
}

export interface TimetableClassBlock {
  periodNumber: number
  /** 1 = Monday … 5 = Friday. */
  dayOfWeek: number
  courseName: string
  courseCode?: string
  room?: string
  teacherName?: string
  sectionId: string
}
