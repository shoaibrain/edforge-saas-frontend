/**
 * The school year on a phone (PhoneYear board): the year's state and school
 * days, a row into the year at a glance (PhoneYearGlance: the mini months in
 * two columns), the terms with Done and Now, the next holiday and the rest on
 * request, and the school week, locked while a year is open. Add holiday is
 * the dock's action. The ⋯ sheet holds the year switcher, Edit year, the
 * school week and Close year…; Open, Make current, Start and Show the next
 * year sit in the year status rows.
 */
import { useEffect, useState } from 'react'
import { Lock, MoreHorizontal, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { GroupedList, InlineAlert, ListRow, MobilePageFrame, Sheet, StatusWord, useAccountBack } from '@edforge/ui'
import { yearStatus } from './plan'
import { holidayLine, nextHoliday, termLine, termStateOf, yearName, type PlannerProps } from './view'
import { YearKey, YearTiles } from './YearTiles'

const STATUS_TONE = { settingUp: 'warning', open: 'success', closing: 'info', closed: 'neutral' } as const
const TERM_TONE = { done: 'neutral', now: 'success', next: 'neutral' } as const

export function PhoneYear(props: PlannerProps) {
  return props.search.view === 'glance' ? <PhoneGlance {...props} /> : <PhoneYearList {...props} />
}

function useAddHoliday(props: PlannerProps) {
  const { t } = useTranslation('calendar')
  const write = props.write
  return write ? { label: t('year.addHoliday'), icon: Plus, onPress: () => write.editHoliday('new') } : undefined
}

function PhoneGlance(props: PlannerProps) {
  const { t } = useTranslation('calendar')
  const { year, ledger, today, calendar, language, setSearch } = props
  const name = yearName(year, calendar, language)
  const inYear = year.startDate.slice(0, 10) <= today && today <= year.endDate.slice(0, 10)
  const lead = [
    ledger ? t('schoolDays', { count: ledger.instructionalDays, n: localDigits(String(ledger.instructionalDays), language) }) : '',
    inYear ? t('year.glance.today', { date: formatSchoolDate(today, 'monthDay', { calendar, language }) }) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <MobilePageFrame
      chrome="pushed"
      title={t('year.glance.title', { year: name })}
      titleDisplay="hidden"
      subtitle={lead || undefined}
      back={{ label: t('year.title'), onPress: () => setSearch({ view: undefined }) }}
      primaryAction={useAddHoliday(props)}
    >
      {calendar === 'bikram_sambat' && <YearKey week={props.week} />}
      <YearTiles {...props} columns={2} />
    </MobilePageFrame>
  )
}

function PhoneYearList(props: PlannerProps) {
  const { t } = useTranslation('calendar')
  const back = useAccountBack({ label: t('year.back'), href: '/academics' })
  const { year, years, months, terms, ledger, today, calendar, language, setSearch, week, write } = props
  const [actions, setActions] = useState(false)
  const [allHolidays, setAllHolidays] = useState(false)
  const status = yearStatus(year, months, today)
  const name = yearName(year, calendar, language)
  const n = (v: number) => localDigits(String(v), language)
  const range = formatSchoolDateRange(year.startDate, year.endDate, 'medium', { calendar, language })
  const lead = [range, ledger ? t('schoolDays', { count: ledger.instructionalDays, n: n(ledger.instructionalDays) }) : ''].filter(Boolean).join(' · ')
  const coming = nextHoliday(props.holidays, today)
  const hasActions = years.length > 1 || week.canChange || !!props.editYear || !!props.closeYear
  const hasStatus = !!(write?.openYear || write?.makeCurrent || write?.startNext || props.nextPlanning)
  useEffect(() => {
    if (props.search.panel) document.getElementById(props.search.panel === 'terms' ? 'year-terms' : 'year-holidays')?.scrollIntoView?.({ block: 'start' })
  }, [props.search.panel])
  const act = (run: () => void) => () => {
    setActions(false)
    run()
  }

  const holidayRow = (holiday: PlannerProps['holidays'][number]) => (
    <ListRow
      key={holiday.holidayId}
      title={holiday.name}
      subtitle={holidayLine(holiday, calendar, language, t)}
      status={{ tone: 'neutral', label: t(`year.holiday.kinds.${holiday.kind}`) }}
      onPress={write ? () => write.editHoliday(holiday.holidayId) : undefined}
    />
  )

  return (
    <MobilePageFrame
      chrome="pushed"
      title={props.title}
      titleDisplay="hidden"
      back={back}
      primaryAction={useAddHoliday(props)}
      trailing={
        hasActions && (
          <button
            type="button"
            aria-label={t('year.actions.more')}
            onClick={() => setActions(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[rgb(var(--tint))]"
          >
            <MoreHorizontal className="h-6 w-6" aria-hidden="true" />
          </button>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-2 px-1">
        <StatusWord tone={STATUS_TONE[status]} label={t(`year.status.${status}`)} />
        <span className="text-[0.9375rem] leading-snug text-[rgb(var(--text-secondary))]">{lead}</span>
      </div>

      {props.ledgerFailed && <InlineAlert variant="warning">{t('year.noLedger')}</InlineAlert>}

      {hasStatus && (
        <GroupedList aria-label={t('year.open.status')}>
          {write?.openYear && (
            <ListRow
              title={<span className="font-semibold text-[rgb(var(--tint-ink))]">{t('year.open.button', { year: name })}</span>}
              onPress={write.openYear}
              disabled={!!write.opensFrom}
              disabledReason={write.opensFrom ? t('year.open.opensFrom', { date: write.opensFrom }) : undefined}
            />
          )}
          {write?.makeCurrent && <ListRow title={t('year.open.makeCurrent')} onPress={write.makeCurrent} />}
          {write?.startNext && (
            <ListRow
              title={<span className="text-[rgb(var(--tint-ink))]">{t('year.next.start', { year: write.startNext.name })}</span>}
              subtitle={t('year.next.notSetUp', { year: write.startNext.name })}
              onPress={write.startNext.start}
            />
          )}
          {props.nextPlanning && (
            <ListRow
              title={<span className="text-[rgb(var(--tint-ink))]">{t('year.next.goTo', { year: props.nextPlanning.name })}</span>}
              subtitle={t('year.next.inPlanning', { year: props.nextPlanning.name })}
              onPress={props.nextPlanning.show}
            />
          )}
        </GroupedList>
      )}

      <GroupedList aria-label={t('year.glance.open')}>
        <ListRow title={t('year.glance.open')} onPress={() => setSearch({ view: 'glance' })} />
      </GroupedList>

      <div id="year-terms">
      <GroupedList header={t('year.terms.title')} footer={terms.length === 0 ? t('year.terms.none') : undefined}>
        {terms.map((term) => {
          const state = termStateOf(term, terms, today)
          const line = termLine(term, months, calendar, language, t)
          return (
            <ListRow
              key={term.id}
              title={term.name}
              subtitle={`${line.months} · ${line.exams ?? t('year.terms.noExams')}`}
              status={state && state !== 'next' ? { tone: TERM_TONE[state], label: t(`year.terms.state.${state}`) } : undefined}
              onPress={write ? () => write.editTerm(term.id) : undefined}
            />
          )
        })}
        {write && <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('year.terms.add')}</span>} onPress={() => write.editTerm('new')} accessory="none" />}
      </GroupedList>

      </div>

      <div id="year-holidays">
      <GroupedList header={t('year.holidays.title')} footer={props.holidaysRead && props.holidays.length === 0 ? t('year.holidays.none') : undefined}>
        {allHolidays
          ? props.holidays.map(holidayRow)
          : coming && (
              <ListRow
                title={coming.holiday.name}
                subtitle={[
                  t(`year.holiday.kinds.${coming.holiday.kind}`),
                  coming.inDays === 0 ? t('year.holidays.now') : t('year.holidays.inDays', { count: coming.inDays, n: n(coming.inDays) }),
                ].join(' · ')}
                value={formatSchoolDate(coming.holiday.date, 'monthDay', { calendar, language })}
                onPress={write ? () => write.editHoliday(coming.holiday.holidayId) : undefined}
              />
            )}
        {!allHolidays && props.holidays.length > 0 && (
          <ListRow title={t('year.holidays.all', { count: props.holidays.length, n: n(props.holidays.length) })} onPress={() => setAllHolidays(true)} />
        )}
        {write && <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('year.holidays.addFull')}</span>} onPress={() => write.editHoliday('new')} accessory="none" />}
        {write?.addPublicHolidays && (
          <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t(props.holidays.length > 0 ? 'year.holidays.reviewPublic' : 'year.holidays.addPublic')}</span>} onPress={write.addPublicHolidays} accessory="none" />
        )}
      </GroupedList>

      </div>

      <GroupedList header={t('year.event.title')} footer={props.holidaysRead && props.events.length === 0 ? t('year.event.none') : undefined}>
        {props.events.map((event) => (
          <ListRow
            key={event.holidayId}
            title={event.name}
            subtitle={holidayLine(event, calendar, language, t)}
            status={{ tone: 'neutral', label: t(`year.holiday.kinds.${event.kind}`) }}
            onPress={write ? () => write.editEvent(event.holidayId) : undefined}
          />
        ))}
        {write && <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('year.event.addFull')}</span>} onPress={() => write.editEvent('new')} accessory="none" />}
      </GroupedList>

      <GroupedList
        header={t('year.week.title')}
        footer={week.lock ? (week.lock.next ? t('year.week.lockedNoteNext', { year: week.lock.year, next: week.lock.next }) : t('year.week.lockedNote', { year: week.lock.year })) : undefined}
      >
        <ListRow
          title={t('year.week.days')}
          subtitle={[week.text || t('year.week.notSet'), week.coming].filter(Boolean).join(' · ')}
          value={
            week.lock ? (
              <span className="inline-flex items-center gap-1 text-sm text-[rgb(var(--text-secondary))]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {t('year.week.lockedShort')}
              </span>
            ) : undefined
          }
          onPress={week.canChange ? props.onChangeWeek : undefined}
        />
      </GroupedList>

      <Sheet open={actions} onClose={() => setActions(false)} title={t('year.actions.title')} padded={false} closeOnBack>
        {years.length > 1 && (
          <GroupedList variant="plain" header={t('year.switchYear')} headingLevel={3}>
            {years.map((y) => (
              <ListRow
                key={y.id}
                title={yearName(y, calendar, language)}
                selected={y.id === year.id}
                onPress={act(() => setSearch({ year: y.id, select: undefined, view: undefined }))}
              />
            ))}
          </GroupedList>
        )}
        {(props.editYear || week.canChange || props.closeYear) && (
          <GroupedList variant="plain" headingLevel={3} aria-label={t('year.menu.label', { year: name })}>
            {props.editYear && <ListRow title={t('year.menu.edit')} onPress={act(props.editYear)} />}
            {week.canChange && <ListRow title={t('year.week.title')} value={week.text} onPress={act(props.onChangeWeek)} />}
            {props.closeYear && <ListRow title={t('year.menu.close')} destructive onPress={act(props.closeYear)} />}
          </GroupedList>
        )}
      </Sheet>
    </MobilePageFrame>
  )
}
