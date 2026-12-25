/**
 * The Exams list's reads (design v2 `exams/list`): the year's exams with
 * their paper progress, who may plan one, and the rows in the school's
 * calendar. Only what the page shows, so its request budget stays small.
 */
import { useMemo, useState } from 'react'
import { useIsSchoolLead } from '@edforge/abac'
import { isRefusal } from '@edforge/api-client/errors'
import { bsOf, formatSchoolDate, getBsMonthNames, localDigits, useSchoolDate } from '@edforge/date-utils'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useCurrentAcademicYear } from '../../../hooks/useSchool'
import { useYearExams } from '../../../hooks/useExams'
import { useExamPermissions } from '../../../hooks/useExamsContext'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAcademicsI18n } from '../../../lib/i18n'
import { daysFrom } from '../../../lib/exams/dates'
import { examRow, inPreset, nextExam, sortExams, stagePresets, type ExamDates, type ExamRow, type StagePreset } from '../../../lib/exams/exams-list'

const AD_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function examDatesFor(calendar: string, language: string): ExamDates {
  const ne = language.startsWith('ne')
  const digits = (s: string) => localDigits(s, language)
  if (calendar === 'bikram_sambat') {
    const names = getBsMonthNames(ne ? 'ne' : 'en')
    return {
      day: (iso) => digits(String(bsOf(iso)?.day ?? Number(iso.slice(8, 10)))),
      monthLong: (iso) => {
        const bs = bsOf(iso)
        return bs ? (names[bs.month - 1] ?? '') : AD_MONTHS[Number(iso.slice(5, 7)) - 1]!
      },
      monthDay: (iso) => formatSchoolDate(iso, 'monthDay', { calendar, language }),
      sameMonth: (a, b) => {
        const x = bsOf(a)
        const y = bsOf(b)
        return !!x && !!y && x.year === y.year && x.month === y.month
      },
    }
  }
  const long = new Intl.DateTimeFormat(ne ? 'ne-NP' : 'en-US', { month: 'long', timeZone: 'UTC' })
  return {
    day: (iso) => digits(String(Number(iso.slice(8, 10)))),
    monthLong: (iso) => long.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)),
    monthDay: (iso) => formatSchoolDate(iso, 'monthDay', { calendar, language }),
    sameMonth: (a, b) => a.slice(0, 7) === b.slice(0, 7),
  }
}

export interface ExamsList {
  state: 'loading' | 'error' | 'denied' | 'empty' | 'ready'
  retry: () => void
  yearLabel: string
  total: number
  rows: ExamRow[]
  presets: StagePreset[]
  preset: StagePreset['key']
  setPreset: (key: StagePreset['key']) => void
  /** Leaders' next-exam card: the exam and the days until it starts. */
  next: { row: ExamRow; days: number } | null
  /** Admin, principal and vice principal: the next-exam card and Plan an exam. */
  lead: boolean
  canPlan: boolean
  /** When the exams on screen were read; 0 before the first read. */
  updatedAt: number
  /** A read failed but its earlier answer is on screen. */
  stale: boolean
}

export function useExamsList(): ExamsList {
  const schoolId = useActiveSchoolId() || ''
  const { t, i18n } = useAcademicsI18n()
  const { today, calendar } = useSchoolDate()
  const language = i18n.language ?? 'en'
  const perms = useExamPermissions(schoolId)
  const lead = useIsSchoolLead(schoolId)
  const yearQuery = useCurrentAcademicYear(schoolId, !!schoolId && perms.view)
  const yearId = yearQuery.data?.yearId ?? ''
  const yearLabel = useYearLabel()(yearQuery.data)
  const exams = useYearExams(schoolId, yearId, perms.view, { progress: true })
  const [preset, setPreset] = useState<StagePreset['key']>('all')

  const dates = useMemo(() => examDatesFor(calendar, language), [calendar, language])
  const sorted = useMemo(() => sortExams(exams.data?.items ?? []), [exams.data])
  const all = useMemo(() => sorted.map((e) => examRow(e, t, dates, today)), [sorted, t, dates, today])
  const presets = useMemo(() => stagePresets(all), [all])
  const rows = useMemo(() => all.filter((r) => inPreset(r, preset)), [all, preset])
  const next = useMemo(() => {
    const e = nextExam(sorted, today)
    const row = e && all.find((r) => r.id === e.examId)
    return e && row ? { row, days: daysFrom(today, e.startDate) } : null
  }, [sorted, all, today])

  const state: ExamsList['state'] = !perms.view || isRefusal(yearQuery.error) || isRefusal(exams.error)
    ? 'denied'
    // Offline with nothing read yet the year never arrives: a failed list, not an empty one.
    : yearQuery.isError || exams.isError || (yearQuery.isPending && yearQuery.fetchStatus === 'paused')
      ? 'error'
      : yearQuery.isLoading || exams.isLoading || (!!yearId && !exams.data)
        ? 'loading'
        : all.length === 0
          ? 'empty'
          : 'ready'

  return {
    state,
    retry: () => {
      void yearQuery.refetch()
      void exams.refetch()
    },
    yearLabel,
    total: all.length,
    rows,
    presets,
    preset,
    setPreset,
    next: lead ? next : null,
    lead,
    canPlan: lead && perms.create,
    updatedAt: exams.dataUpdatedAt,
    stale: exams.isError && !!exams.data,
  }
}
