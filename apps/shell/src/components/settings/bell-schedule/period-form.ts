import type { ClassPeriodDto, ClassPeriodType } from '@aibrains/shared-types'

export const PERIOD_TYPES: ClassPeriodType[] = [
  'instructional',
  'homeroom',
  'lunch',
  'recess',
  'passing',
  'assembly',
  'advisory',
  'study_hall',
  'extracurricular',
]

export interface PeriodFormValues {
  classPeriodName: string
  startTime: string
  endTime: string
  periodType: ClassPeriodType
  isAcademic: boolean
  /** A standalone class period's set (e.g. Lower, Upper, Fri); '' for none. Bell schedules don't carry one. */
  periodSet: string
}

export const minutesOf = (time: string): number => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export const addMinutes = (time: string, minutes: number): string => {
  const total = Math.min(minutesOf(time) + minutes, 23 * 60 + 59)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function blankPeriod(after?: string): PeriodFormValues {
  const startTime = after ?? '08:00'
  return { classPeriodName: '', startTime, endTime: addMinutes(startTime, 45), periodType: 'instructional', isAcademic: true, periodSet: '' }
}

export function periodToForm(p: { classPeriodName: string; startTime: string; endTime: string; periodType?: string; isAcademic?: boolean; periodSet?: string }): PeriodFormValues {
  return {
    classPeriodName: p.classPeriodName,
    startTime: p.startTime,
    endTime: p.endTime,
    periodType: (p.periodType as ClassPeriodType | undefined) ?? 'instructional',
    isAcademic: p.isAcademic ?? true,
    periodSet: p.periodSet ?? '',
  }
}

/**
 * A schedule's periods after one is added, replaced (`index`) or removed
 * (`values` null), in start-time order and numbered from 0, as the PATCH
 * replaces the whole list.
 */
export function nextSchedulePeriods(
  periods: ClassPeriodDto[],
  index: number | null,
  values: PeriodFormValues | null,
): ClassPeriodDto[] {
  const kept = periods.filter((_, i) => i !== index)
  const list = values
    ? [
        ...kept,
        {
          ...(index !== null ? periods[index] : {}),
          classPeriodName: values.classPeriodName.trim(),
          startTime: values.startTime,
          endTime: values.endTime,
          periodType: values.periodType,
          isAcademic: values.isAcademic,
          durationMinutes: minutesOf(values.endTime) - minutesOf(values.startTime),
          periodNumber: 0,
        },
      ]
    : kept
  return [...list]
    .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
    .map((p, i) => ({ ...p, periodNumber: i }))
}
