/**
 * Low attendance, the same everywhere it is counted or shown: a student whose
 * attendance over the last LOW_ATTENDANCE_WINDOW_DAYS days is below
 * LOW_ATTENDANCE_THRESHOLD percent.
 */
export const LOW_ATTENDANCE_THRESHOLD = 90
export const LOW_ATTENDANCE_WINDOW_DAYS = 30

/**
 * The attendance rate a school aims for: the target line on attendance charts
 * and the target mark on attendance meters. A separate idea from the
 * low-attendance threshold. Neither the school configuration nor the
 * attendance policy carries a target yet, so this is the platform's.
 */
export const ATTENDANCE_TARGET = 80
