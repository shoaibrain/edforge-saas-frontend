/**
 * Careful: rebuild this year's calendar. Holidays and school days go back to
 * the year's template, and every change made by hand is lost. Organization
 * admins only on screen (E1); the name of the year is typed to confirm.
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

export function RebuildCalendarCard({ schoolId, isPabson }: { schoolId: string; isPabson: boolean }) {
  const { t } = useTranslation('settings')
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

  return (
    <SettingsCard as="aside" title={t('schoolProfile.careful.title')} description={t('schoolProfile.careful.sub')}>
      <div>
        <SettingsRow
          stacked
          title={t('schoolProfile.careful.rebuild')}
          description={actionable ? t('schoolProfile.careful.rebuildSub') : t('schoolProfile.careful.nothingToRebuild')}
          action={
            <Button variant="outline" size="sm" className="text-[rgb(var(--state-danger-fg))]" disabled={!actionable} onClick={() => setOpen(true)}>
              {t('schoolProfile.careful.rebuildButton')}
            </Button>
          }
        />
      </div>
      <Modal open={open} onClose={close} title={t('schoolProfile.careful.confirmTitle', { year: yearName })} description={t('schoolProfile.careful.confirmBody', { count: totalDays })} size="sm">
        <label className="flex flex-col gap-1.5 text-sm">
          <span>{t('schoolProfile.careful.typeYear', { year: yearName })}</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
        <ModalFooter>
          <Button variant="outline" onClick={close} disabled={generate.isPending}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={rebuild} isLoading={generate.isPending} disabled={typed !== yearName}>
            {t('schoolProfile.careful.rebuildButton')}
          </Button>
        </ModalFooter>
      </Modal>
    </SettingsCard>
  )
}
