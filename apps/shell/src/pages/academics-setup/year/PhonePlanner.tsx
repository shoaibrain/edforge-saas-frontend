/**
 * The school year planner on a phone (G5, SY-08). "School year 2083", its
 * school days and days to go; terms already done fold into one row; each
 * remaining term lists its months ("25 school days · Dashain 1 to 10", the
 * current month with a "Today · 14" pill) and its exam week as a row; then the
 * terms list and the school week. The actions sheet holds what exists today:
 * the year switcher and the school week. Close the year sits with the year's
 * status rows for people who can promote students or close enrollments. People who can
 * change the calendar open a term's or a holiday's sheet from its list (P-8
 * screens 4 and 5) and add Nepal's public holidays.
 */
import { useEffect, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { GroupedList, InlineAlert, ListRow, MobilePageFrame, Sheet, useAccountBack } from '@edforge/ui'
import {
  dayOfMonth,
  monthClosures,
  monthIndexOf,
  monthSchoolDays,
  schoolDaysBetween,
  termOfMonth,
  yearFigures,
  type PlanMonth,
  type PlanTerm,
} from './plan'
import { monthName, yearName, type PlannerProps } from './view'
import { holidayLine } from './YearLists'

export function PhonePlanner(props: PlannerProps) {
  const { t } = useTranslation('calendar')
  const back = useAccountBack({ label: t('year.back'), href: '/academics' })
  const { year, years, months, terms, ledger, names, today, calendar, language, search, setSearch, week } = props
  const [showDone, setShowDone] = useState(false)
  const [actions, setActions] = useState(false)
  const n = (v: number) => localDigits(String(v), language)
  const name = (m: PlanMonth) => monthName(m, calendar, language)
  const figures = ledger ? yearFigures(ledger, today) : null

  useEffect(() => {
    if (search.panel) document.getElementById(search.panel === 'terms' ? 'year-terms' : 'year-months')?.scrollIntoView?.({ block: 'start' })
  }, [search.panel])

  const lead = [
    figures ? t('schoolDays', { count: figures.total, n: n(figures.total) }) : '',
    figures ? t('year.phone.toGo', { n: n(figures.left) }) : '',
    week.text,
  ]
    .filter(Boolean)
    .join(' · ')

  const monthLine = (m: PlanMonth) => {
    if (!ledger) return undefined
    const days = monthSchoolDays(ledger, m)
    const c = monthClosures(ledger, m, names)
    const parts = [t('schoolDays', { count: days, n: n(days) })]
    if (c.days === 0) parts.push(t('year.phone.noClosures'))
    else if (c.groups.length === 1 && c.groups[0].days === c.days) {
      const g = c.groups[0]
      const from = dayOfMonth(m, g.first)
      const to = dayOfMonth(m, g.last)
      parts.push(from === to ? t('year.phone.closureOn', { name: g.name, day: n(from) }) : t('year.phone.closureRange', { name: g.name, from: n(from), to: n(to) }))
    } else parts.push(t('year.phone.closedDays', { count: c.days, n: n(c.days) }))
    return parts.join(' · ')
  }

  const examRow = (term: PlanTerm) => {
    if (!term.examStart || !term.examEnd) return null
    const i = monthIndexOf(months, term.examStart)
    const j = monthIndexOf(months, term.examEnd)
    if (i < 0) return null
    const end = months[j] ?? months[i]
    const from = `${n(dayOfMonth(months[i], term.examStart))}${i === j ? '' : ` ${name(months[i])}`}`
    const to = `${n(dayOfMonth(end, term.examEnd))} ${name(end)}`
    return <ListRow key={`exam-${term.id}`} title={t('year.phone.examWeek')} subtitle={t('year.phone.examLine', { term: term.name, from, to })} />
  }

  const monthRow = (m: PlanMonth) => {
    const now = m.start <= today && today <= m.end
    return (
      <ListRow
        key={m.key}
        title={now ? <b className="font-semibold">{name(m)}</b> : name(m)}
        subtitle={monthLine(m)}
        value={
          now ? (
            <span className="whitespace-nowrap rounded-full bg-[rgb(var(--cal-today))] px-2.5 py-1 text-sm font-semibold text-[rgb(var(--cal-on-today))]">
              {t('year.phone.today', { day: n(dayOfMonth(m, today)) })}
            </span>
          ) : undefined
        }
        className={now ? 'border-s-4 border-[rgb(var(--cal-term-band))]' : undefined}
      />
    )
  }

  const byTerm = months.map((m) => termOfMonth(m, terms))
  const done = terms.filter((term) => term.end < today)
  const doneMonths = months.filter((_, i) => byTerm[i] >= 0 && terms[byTerm[i]].end < today)
  const shownTerms = terms.map((term, index) => ({ term, index })).filter(({ term }) => showDone || term.end >= today)
  const outside = months.filter((_, i) => byTerm[i] < 0)
  const hasActions = years.length > 1 || week.canChange
  const list = (items: string[]) => new Intl.ListFormat(language === 'ne' ? 'ne' : 'en', { type: 'conjunction' }).format(items)

  return (
    <MobilePageFrame
      chrome="pushed"
      title={props.title}
      subtitle={lead || undefined}
      back={back}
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
      {props.ledgerFailed && <InlineAlert variant="warning">{t('year.timeline.noLedger')}</InlineAlert>}

      {(props.write?.openYear || props.write?.makeCurrent || props.write?.startNext || props.nextPlanning || props.closeYear) && (
        <GroupedList aria-label={t('year.open.status')}>
          {props.write?.openYear && (
            <ListRow
              title={<span className="font-semibold text-[rgb(var(--tint-ink))]">{t('year.open.button', { year: yearName(year, calendar, language) })}</span>}
              onPress={props.write.openYear}
              disabled={!!props.write.opensFrom}
              disabledReason={props.write.opensFrom ? t('year.open.opensFrom', { date: props.write.opensFrom }) : undefined}
            />
          )}
          {props.write?.makeCurrent && <ListRow title={t('year.open.makeCurrent')} onPress={props.write.makeCurrent} />}
          {props.closeYear && <ListRow title={t('year.close.button')} onPress={props.closeYear} />}
          {props.write?.startNext && (
            <ListRow
              title={<span className="text-[rgb(var(--tint-ink))]">{t('year.next.start', { year: props.write.startNext.name })}</span>}
              subtitle={t('year.next.notSetUp', { year: props.write.startNext.name })}
              onPress={props.write.startNext.start}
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

      <div id="year-months" className="flex flex-col gap-5">
        {done.length > 0 && !showDone && (
          <GroupedList aria-label={t('year.phone.done')}>
            <ListRow
              className="border-s-4 border-[rgb(var(--text-secondary))]"
              title={t('year.phone.termsDone', { names: list(done.map((term) => term.name)) })}
              subtitle={[
                doneMonths.length ? t('year.week.range', { from: name(doneMonths[0]), to: name(doneMonths[doneMonths.length - 1]) }) : '',
                ledger ? t('schoolDays', { count: schoolDaysBetween(ledger, done[0].start, done[done.length - 1].end), n: n(schoolDaysBetween(ledger, done[0].start, done[done.length - 1].end)) }) : '',
                t('year.phone.done'),
              ]
                .filter(Boolean)
                .join(' · ')}
              onPress={() => setShowDone(true)}
            />
          </GroupedList>
        )}

        {shownTerms.map(({ term, index }) => {
          const current = term.start <= today && today <= term.end
          const own = months.filter((m, i) => byTerm[i] === index && (!current || m.end >= today))
          const examMonth = term.examStart ? monthIndexOf(months, term.examStart) : -1
          return (
            <GroupedList key={term.id} header={current ? `${term.name} · ${t('year.phone.now')}` : term.name}>
              {own.flatMap((m) => [monthRow(m), ...(months[examMonth]?.key === m.key ? [examRow(term)] : [])])}
              {!own.some((m) => months[examMonth]?.key === m.key) && term.examEnd && term.examEnd >= today ? examRow(term) : null}
            </GroupedList>
          )
        })}

        {outside.length > 0 && <GroupedList header={t('year.phone.outsideTerms')}>{outside.map(monthRow)}</GroupedList>}
      </div>

      <div id="year-terms">
        <GroupedList header={t('year.phone.termsList')} footer={terms.length === 0 ? t('year.timeline.noTerms') : undefined}>
          {terms.map((term) => (
            <ListRow
              key={term.id}
              onPress={props.write ? () => props.write!.editTerm(term.id) : undefined}
              title={term.name}
              subtitle={
                ledger
                  ? t('year.phone.termLine', {
                      dates: formatSchoolDateRange(term.start, term.end, 'medium', { calendar, language }),
                      days: t('schoolDays', { count: schoolDaysBetween(ledger, term.start, term.end), n: n(schoolDaysBetween(ledger, term.start, term.end)) }),
                    })
                  : formatSchoolDateRange(term.start, term.end, 'medium', { calendar, language })
              }
            />
          ))}
          {props.write && <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('year.terms.add')}</span>} onPress={() => props.write!.editTerm('new')} accessory="none" />}
        </GroupedList>
      </div>

      <GroupedList header={t('year.holidays.title')} footer={props.holidaysRead && props.holidays.length === 0 ? t('year.holidays.none') : undefined}>
        {props.holidays.map((holiday) => (
          <ListRow
            key={holiday.holidayId}
            title={holiday.name}
            subtitle={holidayLine(holiday, calendar, language, t)}
            status={{ tone: 'neutral', label: t(`year.holiday.kinds.${holiday.kind}`) }}
            onPress={props.write ? () => props.write!.editHoliday(holiday.holidayId) : undefined}
          />
        ))}
        {props.write && <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('year.holidays.add')}</span>} onPress={() => props.write!.editHoliday('new')} accessory="none" />}
        {props.write?.addPublicHolidays && (
          <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('year.holidays.addPublic')}</span>} onPress={props.write.addPublicHolidays} accessory="none" />
        )}
      </GroupedList>

      <GroupedList header={t('year.week.title')} footer={week.locked ?? undefined}>
        <ListRow title={week.text || t('year.week.notSet')} onPress={week.canChange ? props.onChangeWeek : undefined} />
      </GroupedList>

      <Sheet open={actions} onClose={() => setActions(false)} title={t('year.actions.title')} padded={false} closeOnBack>
        {years.length > 1 && (
          <GroupedList variant="plain" header={t('year.switchYear')} headingLevel={3}>
            {years.map((y) => (
              <ListRow
                key={y.id}
                title={yearName(y, calendar, language)}
                selected={y.id === year.id}
                onPress={() => {
                  setActions(false)
                  setSearch({ year: y.id, select: undefined })
                }}
              />
            ))}
          </GroupedList>
        )}
        {week.canChange && (
          <GroupedList variant="plain" headingLevel={3} aria-label={t('year.actions.title')}>
            <ListRow
              title={t('year.week.title')}
              value={week.text}
              onPress={() => {
                setActions(false)
                props.onChangeWeek()
              }}
            />
          </GroupedList>
        )}
      </Sheet>
    </MobilePageFrame>
  )
}
