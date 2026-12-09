/**
 * "Start 2084" (S5-08, P-8 "New year"): the server's dry run of the rollover
 * shows the new year before anything is made (its dates, the terms carried
 * over, the school week, the bell schedules); Nepal's public holidays for
 * the new year can be added with it. Start makes the year and shows it.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { Button, Checkbox, GroupedList, InlineAlert, ListRow, Modal, Skeleton, StatusBadge } from '@edforge/ui'
import type { PlanCalendar } from './plan'
import { seedHolidays, useHolidaySeedList } from './holidays'
import { holidaysWithin, useRolloverPreview, useStartYear, weekDays, type NextYear } from './nextYear'
import { WriteError } from './fields'
import { weekText } from './view'

interface StartYearProps {
  schoolId: string
  next: NextYear
  /** "2084" in the person's digits. */
  name: string
  archetype: string
  calendar: PlanCalendar
  language: string
  /** Shows a year in the planner. */
  showYear: (yearId: string) => void
  onClose: () => void
}

export function StartYearDialog({ schoolId, next, name, archetype, calendar, language, showYear, onClose }: StartYearProps) {
  const { t } = useTranslation('calendar')
  const preview = useRolloverPreview(schoolId, next)
  const start = useStartYear(schoolId, next)
  const seeds = useHolidaySeedList(archetype, next.bsYear, !!next.bsYear)
  const [withHolidays, setWithHolidays] = useState(true)
  const n = (v: number) => localDigits(String(v), language)
  const plan = preview.data
  const target = plan?.targetYear
  const range = (from: string, to: string) => formatSchoolDateRange(from, to, 'medium', { calendar, language, secondary: calendar === 'bikram_sambat' })
  const seed = seeds.data?.seed ?? null
  const holidays = seed && target ? holidaysWithin(seedHolidays(seed), target.startDate, target.endDate) : []
  const exists = !!plan?.alreadyExists

  const submit = () =>
    start.mutate(
      { holidays: withHolidays ? holidays : [] },
      {
        onSuccess: ({ result, failed }) => {
          if (failed.length) toast.warning(t('year.next.holidaysFailed', { year: name, count: failed.length, n: n(failed.length) }))
          else toast.success(t('year.next.started', { year: name }))
          if (result.targetYear.yearId) showYear(result.targetYear.yearId)
          onClose()
        },
      },
    )

  return (
    <Modal
      open
      onClose={onClose}
      title={t('year.next.title', { year: name })}
      presentation="auto"
      closeDisabled={start.isPending}
      footer={
        <div className="flex gap-2">
          {exists && target?.yearId ? (
            <Button
              className="min-h-11 flex-1"
              onClick={() => {
                showYear(target.yearId!)
                onClose()
              }}
            >
              {t('year.next.goTo', { year: name })}
            </Button>
          ) : (
            <Button className="min-h-11 flex-1" onClick={submit} isLoading={start.isPending} disabled={!plan || exists}>
              {t('year.next.start', { year: name })}
            </Button>
          )}
          <Button variant="outline" className="min-h-11" onClick={onClose} disabled={start.isPending}>
            {t('year.next.notNow')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {preview.isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : preview.isError ? (
          <>
            <WriteError error={preview.error} />
            <Button variant="outline" className="min-h-11 self-start" onClick={() => void preview.refetch()}>
              {t('year.next.retry')}
            </Button>
          </>
        ) : plan && target ? (
          <>
            {exists && <InlineAlert variant="info">{t('year.next.exists', { year: name })}</InlineAlert>}
            <GroupedList variant="plain" aria-label={t('year.next.preview', { year: name })}>
              <ListRow title={t('year.next.dates')} subtitle={range(target.startDate, target.endDate)} />
              <ListRow title={t('year.next.week')} subtitle={weekText(weekDays(plan.schoolWeek.schoolDays), language, t) || t('year.week.notSet')} />
              <ListRow title={t('year.next.bells')} value={n(plan.bellSchedules.length)} />
            </GroupedList>
            <GroupedList
              variant="plain"
              header={t('year.next.terms', { count: plan.terms.length, n: n(plan.terms.length) })}
              footer={plan.terms.length === 0 ? t('year.next.noTerms') : undefined}
            >
              {plan.terms.map((term) => (
                <ListRow key={term.sourceTermId} title={term.name} subtitle={range(term.startDate, term.endDate)} />
              ))}
            </GroupedList>
            {!exists && seed && holidays.length > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                <Checkbox
                  id="start-year-holidays"
                  label={t('year.next.holidays', { count: holidays.length, n: n(holidays.length) })}
                  checked={withHolidays}
                  onChange={(e) => setWithHolidays(e.target.checked)}
                  className="min-h-11"
                />
                <StatusBadge tone={seed.source.status === 'confirmed' ? 'success' : 'warning'} size="md">
                  {t(`year.publicHolidays.status.${seed.source.status}`)}
                </StatusBadge>
              </div>
            )}
            <WriteError error={start.error} />
          </>
        ) : null}
      </div>
    </Modal>
  )
}
