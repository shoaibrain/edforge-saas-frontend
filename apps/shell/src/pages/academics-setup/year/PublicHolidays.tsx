/**
 * "Add Nepal's public holidays" (S5-02): the PABSON seed list for the year's
 * BS year from `GET /holiday-seeds`, with its status (provisional until the
 * government confirms the dates). Holidays already on a date the year has
 * are left out; the rest are added one POST each, the seed's `source` kept
 * on every holiday.
 */
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { Button, Drawer, GroupedList, InlineAlert, ListRow, Skeleton, StatusBadge } from '@edforge/ui'
import type { CreateHolidayDto, Holiday } from '@/services/tenant.service'
import type { PlanCalendar, PlanYear } from './plan'
import { kindOf, seedHolidays, spanDays, useHolidaySeedList, useHolidayWrites } from './holidays'
import { WriteError } from './fields'

interface PublicHolidaysProps {
  schoolId: string
  year: PlanYear
  bsYear: number
  archetype: string
  holidays: readonly Holiday[]
  calendar: PlanCalendar
  language: string
  onClose: () => void
}

export function PublicHolidaysPanel({ schoolId, year, bsYear, archetype, holidays, calendar, language, onClose }: PublicHolidaysProps) {
  const { t } = useTranslation('calendar')
  const seeds = useHolidaySeedList(archetype, bsYear, true)
  const { addMany } = useHolidayWrites(schoolId, year.id)
  const seed = seeds.data?.seed ?? null
  const taken = new Set(holidays.map((h) => h.date.slice(0, 10)))
  const pending = seed ? seedHolidays(seed).filter((h) => !taken.has(h.date)) : []
  const failed = addMany.data ?? []
  const n = (v: number) => localDigits(String(v), language)
  const yearText = n(bsYear)
  const when = (h: CreateHolidayDto) =>
    h.endDate ? formatSchoolDateRange(h.date, h.endDate, 'monthDay', { calendar, language }) : formatSchoolDate(h.date, 'monthDay', { calendar, language })

  const add = () =>
    addMany.mutate(pending, {
      onSuccess: (failures) => {
        if (failures.length) return
        toast.success(t('year.publicHolidays.added', { count: pending.length, n: n(pending.length) }))
        onClose()
      },
    })

  return (
    <Drawer
      open
      onClose={onClose}
      title={t('year.publicHolidays.title', { year: yearText })}
      presentation="auto"
      closeDisabled={addMany.isPending}
      footer={
        pending.length > 0 ? (
          <Button className="min-h-11 w-full" onClick={add} isLoading={addMany.isPending}>
            {t('year.publicHolidays.add', { count: pending.length, n: n(pending.length) })}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {seeds.isPending ? (
          <Skeleton className="h-40 w-full" />
        ) : seeds.isError ? (
          <InlineAlert variant="warning">
            {t('year.publicHolidays.failed')}{' '}
            <Button variant="ghost" className="min-h-11" onClick={() => void seeds.refetch()}>
              {t('year.publicHolidays.retry')}
            </Button>
          </InlineAlert>
        ) : !seed ? (
          <InlineAlert variant="info">{t('year.publicHolidays.none', { year: yearText })}</InlineAlert>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={seed.source.status === 'confirmed' ? 'success' : 'warning'} size="md">
                {t(`year.publicHolidays.status.${seed.source.status}`)}
              </StatusBadge>
              <span className="text-sm text-[rgb(var(--text-secondary))]">{seed.academicYearLabel}</span>
            </div>
            {pending.length === 0 ? (
              <InlineAlert variant="success">{t('year.publicHolidays.allAdded')}</InlineAlert>
            ) : (
              <GroupedList variant="plain" aria-label={t('year.publicHolidays.title', { year: yearText })}>
                {pending.map((h) => {
                  const days = spanDays(h.date, h.endDate)
                  return (
                    <ListRow
                      key={`${h.date}-${h.name}`}
                      title={h.name}
                      subtitle={`${when(h)} · ${t('year.terms.days', { count: days, n: n(days) })}`}
                      value={t(`year.holiday.kinds.${kindOf(h.holidayType)}`)}
                    />
                  )
                })}
              </GroupedList>
            )}
            {failed.length > 0 && (
              <>
                <WriteError error={failed[0].error} />
                <ul className="m-0 list-disc ps-5 text-sm text-[rgb(var(--text-primary))]">
                  {failed.map((f) => (
                    <li key={`${f.body.date}-${f.body.name}`}>{f.body.name}</li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </Drawer>
  )
}
