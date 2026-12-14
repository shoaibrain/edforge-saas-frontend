/**
 * "Add Nepal's public holidays" (S5-02): the PABSON seed list for the year's
 * BS year from `GET /holiday-seeds`, with its status (provisional until the
 * government confirms the dates). With holidays already in the year it is a
 * review (#1070): a seed holiday that shares a day or a name with one of the
 * year's holidays or breaks is listed as already there, beside the one that
 * covers it, and is never written; only the rest are offered and added, one
 * calendar block each, the seed's `source` kept on every block. A list that
 * is another region's (`appliedFallback: 'country'`) says so before adding.
 */
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { Button, Drawer, GroupedList, InlineAlert, ListRow, Skeleton, StatusBadge } from '@edforge/ui'
import type { PlanCalendar, PlanYear } from './plan'
import { kindOf, seedAgainstYear, seedHolidays, spanDays, useHolidaySeedList, useHolidayWrites, type HolidayBody, type PlanHoliday } from './holidays'
import { WriteError } from './fields'

interface PublicHolidaysProps {
  schoolId: string
  year: PlanYear
  bsYear: number
  archetype: string
  holidays: readonly PlanHoliday[]
  calendar: PlanCalendar
  language: string
  onClose: () => void
}

export function PublicHolidaysPanel({ schoolId, year, bsYear, archetype, holidays, calendar, language, onClose }: PublicHolidaysProps) {
  const { t } = useTranslation('calendar')
  const seeds = useHolidaySeedList(archetype, bsYear, true)
  const { addMany } = useHolidayWrites(schoolId, year.id)
  const seed = seeds.data?.seed ?? null
  const { add: pending, covered } = seed ? seedAgainstYear(seedHolidays(seed), holidays) : { add: [], covered: [] }
  const fallback = seeds.data?.appliedFallback === 'country'
  const failed = addMany.data ?? []
  const n = (v: number) => localDigits(String(v), language)
  const yearText = n(bsYear)
  const when = (h: HolidayBody) =>
    h.endDate ? formatSchoolDateRange(h.date, h.endDate, 'monthDay', { calendar, language }) : formatSchoolDate(h.date, 'monthDay', { calendar, language })

  const sameDay = (h: HolidayBody, by: PlanHoliday) => by.name === h.name && by.date === h.date && (by.endDate ?? by.date) === (h.endDate ?? h.date)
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
            {fallback && <InlineAlert variant="warning">{t('year.publicHolidays.fallback')}</InlineAlert>}
            {covered.length > 0 && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('year.publicHolidays.alreadyIn', { count: covered.length, n: n(covered.length) })}</p>}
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
                      value={t(`year.holiday.kinds.${kindOf(h) ?? 'federal'}`)}
                    />
                  )
                })}
              </GroupedList>
            )}
            {covered.length > 0 && (
              <GroupedList variant="plain" header={t('year.publicHolidays.alreadyHeader', { count: covered.length, n: n(covered.length) })}>
                {covered.map(({ seed: h, by }) => (
                  <ListRow
                    key={`${h.date}-${h.name}`}
                    title={h.name}
                    subtitle={sameDay(h, by) ? when(h) : t('year.publicHolidays.coveredBy', { name: by.name, when: when(by) })}
                  />
                ))}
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
