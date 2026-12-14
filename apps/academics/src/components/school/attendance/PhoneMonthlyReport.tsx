/**
 * The monthly attendance report on a phone (?tab=attendance&mode=report):
 * pick a month in a sheet, read one row per grade with the month's rate, and
 * download the same file the desktop report sends. The per-student grid and
 * the day calendar stay on larger screens (#717 spec §5.1, item 8).
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { isCode } from '@edforge/api-client/errors'
import { ChevronDown } from 'lucide-react'
import { Button, InlineAlert, MobileCardList, MobileCardRow, MobilePageFrame, PickerSheet, cn, focusRingInset } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { longDate } from '../../../lib/school-date'
import { getMonthlyAttendanceReport, parseApiError } from '../../../services/academics.service'
import { BS_MONTH_NAMES_EN as BS_MONTH_NAMES } from '@edforge/date-utils'
import { sortGradeCodes } from '../../../schemas/course.form'
import { monthsOfYear, monthState, type SchoolMonth } from '../../../lib/school/calendar'
import { gradesLabel } from '../../../lib/school/classrooms'
import { groupByGrade, type ReportRow } from '../../../lib/school/monthly-report'
import type { YearInfo } from '../classrooms/useClassroomsData'
import { ReportIncomplete } from './ReportIncomplete'
import { NOT_READY_CODES, downloadMonthlyReport } from './report-download'

export interface PhoneMonthlyReportProps {
  schoolId: string
  year: YearInfo
  today: string
  calendarSystem: string
  onBack: () => void
}

export function PhoneMonthlyReport({ schoolId, year, today, calendarSystem, onBack }: PhoneMonthlyReportProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { month?: string }
  const [pickOpen, setPickOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const bs = calendarSystem === 'bikram_sambat'

  const months = useMemo<SchoolMonth[]>(() => (year.startDate && year.endDate ? monthsOfYear(year.startDate.slice(0, 10), year.endDate.slice(0, 10), calendarSystem) : []), [year, calendarSystem])
  const available = months.filter((m) => monthState(m, today) !== 'future')
  const fallback = available.find((m) => monthState(m, today) === 'current') ?? available[available.length - 1] ?? null
  const month = available.find((m) => m.key === search.month) ?? fallback
  const monthName = (m: SchoolMonth) =>
    bs ? `${BS_MONTH_NAMES[m.month - 1]} ${m.year}` : new Date(`${m.start}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

  const report = useQuery({
    queryKey: ['attendance', 'monthly-report', schoolId, year.yearId, month?.key],
    queryFn: () => getMonthlyAttendanceReport(schoolId, year.yearId, month?.key ?? ''),
    enabled: !!schoolId && !!month,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const rows = (report.data?.rows ?? []) as ReportRow[]
  const { grades, all } = groupByGrade(rows, sortGradeCodes, 'grade')
  const notReady = isCode(report.error, ...NOT_READY_CODES)
  const rate = (v: number | null) => (v === null ? t('attendance.phone.report.noDays') : t('attendance.phone.report.rate', { rate: formatNumber(v) }))

  const download = async () => {
    if (!month) return
    setDownloading(true)
    await downloadMonthlyReport(schoolId, year.yearId, month.key, t)
    setDownloading(false)
  }

  return (
    <MobilePageFrame
      title={t('school.report.title')}
      back={{ label: t('attendance.phone.board.back'), onPress: onBack }}
      subtitle={
        month ? (
          <button
            type="button"
            onClick={() => setPickOpen(true)}
            aria-label={t('attendance.phone.report.change', { month: monthName(month) })}
            className={cn('-mx-1 inline-flex min-h-11 items-center gap-1 rounded-lg border-0 bg-transparent px-1 text-base font-medium text-[rgb(var(--tint))]', focusRingInset)}
          >
            {monthName(month)}
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          </button>
        ) : undefined
      }
    >
      {report.isError ? (
        <InlineAlert variant="danger">
          <span className="flex flex-col items-start gap-2">
            {notReady ? t('school.report.incomplete') : parseApiError(report.error).message}
            {notReady && <Button variant="outline" size="sm" onClick={() => void report.refetch()}>{t('school.report.retry')}</Button>}
          </span>
        </InlineAlert>
      ) : (
        <MobileCardList
          items={grades}
          getKey={(g) => g.grade || 'none'}
          state={report.isLoading ? 'loading' : rows.length === 0 ? 'empty' : 'ready'}
          empty={{ title: month ? t('school.report.empty', { month: monthName(month) }) : t('attendance.phone.report.noMonth') }}
          header={month && report.data ? t('attendance.phone.report.header', { days: formatNumber(report.data.schoolDays), through: longDate(report.data.throughDate.slice(0, 10), calendarSystem) }) : undefined}
          footer={rows.length > 0 ? t('attendance.phone.report.footer', { students: formatNumber(all.students), rate: rate(all.rate) }) : undefined}
          renderRow={(g) => (
            <MobileCardRow
              title={g.grade ? gradesLabel([g.grade], t) : t('school.report.noGrade')}
              meta={t('school.report.students', { count: g.students })}
              trailing={rate(g.rate)}
            />
          )}
        />
      )}

      {report.data && <ReportIncomplete report={report.data} />}

      {report.data && (report.data.missingClassroomDays.length > 0 || report.data.reportingIdMissingCount > 0 || report.data.reportingGradeUnmappedCount > 0) && (
        <InlineAlert variant="warning" title={t('school.report.toCheck')}>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {report.data.missingClassroomDays.length > 0 && <li>{t('school.report.missingClassroomDays', { count: report.data.missingClassroomDays.length })}</li>}
            {report.data.reportingIdMissingCount > 0 && <li>{t('school.report.reportingIdMissing', { count: report.data.reportingIdMissingCount })}</li>}
            {report.data.reportingGradeUnmappedCount > 0 && <li>{t('school.report.reportingGradeUnmapped', { count: report.data.reportingGradeUnmappedCount })}</li>}
          </ul>
        </InlineAlert>
      )}

      <Button size="lg" className="w-full" onClick={() => void download()} disabled={!report.data || rows.length === 0 || downloading} isLoading={downloading}>
        {t('school.report.downloadButton')}
      </Button>
      <p className="-mt-3 m-0 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{t('school.report.downloadNote')}</p>

      <PickerSheet
        open={pickOpen}
        onClose={() => setPickOpen(false)}
        title={t('attendance.phone.report.pick')}
        value={month?.key ?? null}
        options={available.map((m) => ({ value: m.key, label: monthName(m), description: t(`school.report.state.${monthState(m, today)}`) }))}
        onSelect={(key) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, month: key === fallback?.key ? undefined : key })) as never, replace: true })}
      />
    </MobilePageFrame>
  )
}
