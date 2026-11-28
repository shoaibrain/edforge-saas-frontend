/**
 * Careful: rebuild this year's calendar. Holidays and school days go back to
 * the year's template, and every change made by hand is lost. Organization
 * admins only on screen (E1); the name of the year is typed to confirm.
 *
 * Two ways in, one dialog: the Careful card (school profile) and a red text
 * link under the school year page's calendar.
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from '@edforge/i18n'
import { academicYearLabel } from '@edforge/date-utils'
import { Button, Input, Modal, ModalFooter } from '@edforge/ui'
import { tenantService } from '@/services/tenant.service'
import { useLocaleDefaults } from '@/hooks/useLocaleDefaults'
import { useCalendarStats, useGenerateCalendar, useLocaleHolidays } from '@/hooks/useCalendar'
import { SettingsCard, SettingsRow } from '@/components/settings/SettingsShared'

interface YearLike {
  yearId?: string
  id?: string
  name?: string
  status?: string
  startDate?: string
  endDate?: string
}

/** The open year, its day count and the rebuild itself, behind a typed confirm. */
function useRebuildCalendar(schoolId: string, isPabson: boolean) {
  const localeDefaults = useLocaleDefaults()
  const { data: academicYears } = useQuery({
    queryKey: ['academicYears', schoolId],
    queryFn: () => tenantService.getAcademicYears(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
  const years: YearLike[] = Array.isArray(academicYears) ? academicYears : ((academicYears as { data?: YearLike[] } | undefined)?.data ?? [])
  const year = years.find((y) => y.status === 'active')
  const yearId = year?.yearId || year?.id || ''
  // Typed to confirm, so it is the name people say ("2083"), not a generated slug.
  const yearName = year ? academicYearLabel(year, isPabson ? 'bikram_sambat' : 'gregorian') || year.name || '' : ''

  const { data: stats } = useCalendarStats(schoolId, yearId, !!yearId)
  const totalDays = (stats as { totalDays?: number } | undefined)?.totalDays ?? 0
  const { data: holidayList } = useLocaleHolidays(schoolId, isPabson ? 'np' : 'us', year?.startDate || '', year?.endDate || '', !!yearId)
  const holidays = Array.isArray(holidayList) ? (holidayList as { date: string; name: string }[]) : []
  const generate = useGenerateCalendar(schoolId)

  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const close = () => {
    if (generate.isPending) return
    setOpen(false)
    setTyped('')
  }
  const rebuild = () => {
    if (!year || typed !== yearName) return
    generate.mutate(
      {
        yearId,
        data: {
          academicYearId: yearId,
          startDate: year.startDate,
          endDate: year.endDate,
          includeWeekends: false,
          schoolDays: localeDefaults.schoolDays,
          holidays: holidays.map((h) => ({ date: h.date, name: h.name, eventType: 'holiday' as const })),
        },
      } as never,
      { onSuccess: close },
    )
  }
  const actionable = !!yearId && totalDays > 0
  return { yearId, yearName, totalDays, actionable, open, setOpen, typed, setTyped, close, rebuild, isPending: generate.isPending }
}

type Rebuild = ReturnType<typeof useRebuildCalendar>

function RebuildCalendarDialog({ r }: { r: Rebuild }) {
  const { t } = useTranslation('settings')
  return (
    <Modal open={r.open} onClose={r.close} title={t('schoolProfile.careful.confirmTitle', { year: r.yearName })} description={t('schoolProfile.careful.confirmBody', { count: r.totalDays })} size="sm">
      <label className="flex flex-col gap-1.5 text-sm">
        <span>{t('schoolProfile.careful.typeYear', { year: r.yearName })}</span>
        <Input value={r.typed} onChange={(e) => r.setTyped(e.target.value)} autoComplete="off" />
      </label>
      <ModalFooter>
        <Button variant="outline" onClick={r.close} disabled={r.isPending}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" onClick={r.rebuild} isLoading={r.isPending} disabled={r.typed !== r.yearName}>
          {t('schoolProfile.careful.rebuildButton')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

export function RebuildCalendarCard({ schoolId, isPabson }: { schoolId: string; isPabson: boolean }) {
  const { t } = useTranslation('settings')
  const r = useRebuildCalendar(schoolId, isPabson)
  return (
    <SettingsCard as="aside" title={t('schoolProfile.careful.title')} description={t('schoolProfile.careful.sub')}>
      <div>
        <SettingsRow
          stacked
          title={t('schoolProfile.careful.rebuild')}
          description={r.actionable ? t('schoolProfile.careful.rebuildSub') : t('schoolProfile.careful.nothingToRebuild')}
          action={
            <Button variant="outline" size="sm" className="text-[rgb(var(--state-danger-fg))]" disabled={!r.actionable} onClick={() => r.setOpen(true)}>
              {t('schoolProfile.careful.rebuildButton')}
            </Button>
          }
        />
      </div>
      <RebuildCalendarDialog r={r} />
    </SettingsCard>
  )
}

/**
 * The same rebuild as a red text link (the school year page, under the
 * calendar). Shows nothing while the open year has no calendar to rebuild.
 */
export function RebuildCalendarLink({ schoolId, isPabson, className }: { schoolId: string; isPabson: boolean; className?: string }) {
  const { t } = useTranslation('settings')
  const r = useRebuildCalendar(schoolId, isPabson)
  if (!r.actionable) return null
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => r.setOpen(true)}
        className="text-sm font-semibold text-[rgb(var(--state-danger-fg))] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[rgb(var(--border-focus))]"
      >
        {t('schoolProfile.careful.rebuild')}
      </button>
      <p className="m-0 mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">{t('schoolProfile.careful.rebuildSub')}</p>
      <RebuildCalendarDialog r={r} />
    </div>
  )
}
