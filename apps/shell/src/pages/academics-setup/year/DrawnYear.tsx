/**
 * The drawn School year settings page (shell-settings-school-year): the year in
 * sentences, its terms and the next year. A term opens its sheet on this page;
 * every other value opens the planner (`?manage`).
 */
import { Fragment, useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Calendar, CalendarOff, CalendarPlus, ChevronRight, Layers, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { academicYearLabel, bsOf, formatSchoolDate, localDigits, useSchoolDate } from '@edforge/date-utils'
import { useDockPlace } from '@edforge/config/dock-place'
import {
  ErrorState,
  PageHead,
  PageSchoolLine,
  ReadOnlyLine,
  SettingValue,
  SettingsFoot,
  SettingsPage,
  SettingsRule,
  SettingsRules,
  SettingsSection,
  SettingsSkeleton,
  focusRingInset,
  useBreakpoint,
} from '@edforge/ui'
import { termAt } from '@/components/calendar/data/term'
import { useActiveSchool } from '@/lib/shell-context'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { usePlannerData } from './usePlannerData'
import { laterPlanningYear, nextYearAfter } from './nextYear'
import { schoolDaysBetween, yearFigures, type PlanCalendar } from './plan'
import { yearName } from './view'
import { monthDayText, sameMonth } from './dayText'
import { TermSheet } from './TermSheet'
import type { YearSearch } from './search'

const PATH = '/academics/setup/year'

const yearAfter = (iso: string) => `${Number(iso.slice(0, 4)) + 1}${iso.slice(4, 10)}`
const dayNumber = (iso: string, calendar: PlanCalendar) => (calendar === 'bikram_sambat' ? bsOf(iso)!.day : Number(iso.slice(8, 10)))

/** A translated sentence with controls where its `{{…}}` marks are, in whatever order the language puts them. */
function sentence(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/\[\[(\w+)\]\]/).map((piece, i) => <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>)
}

export function DrawnYearPage({ schoolId, yearId, termId }: { schoolId: string; yearId?: string; termId?: string }) {
  const { t, i18n } = useTranslation('calendar')
  const { t: tNav } = useTranslation('nav')
  const language = i18n.language === 'ne' ? 'ne' : 'en'
  const navigate = useNavigate()
  const { today, calendar: workspaceCalendar } = useSchoolDate()
  const calendar: PlanCalendar = workspaceCalendar === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  const { canEditCalendar } = useSchedulingAccess(schoolId)
  const { activeSchool } = useActiveSchool()
  const data = usePlannerData(schoolId, calendar, yearId)
  const phone = useBreakpoint() === 'phone'
  useDockPlace({ shape: 'record', kind: 'SchoolSettings', back: { label: tNav('settings'), href: '/settings' } })

  const n = (value: number) => localDigits(String(value), language)
  const open = (next: YearSearch) => void navigate({ to: PATH, search: { year: yearId, ...next } } as never)
  const said = { calendar, language }
  const date = (value: string) => formatSchoolDate(value, 'weekday', { calendar, language })
  const range = (from: string, to: string) =>
    t('year.drawn.range', { from: monthDayText(from, said), to: sameMonth(from, to, calendar) ? localDigits(String(dayNumber(to, calendar)), language) : monthDayText(to, said) })
  const closeSheet = () => open({ term: undefined })

  const year = data.year
  const writable = canEditCalendar && !!year && year.status !== 'completed' && year.status !== 'archived'
  const next = useMemo(() => (writable && year ? nextYearAfter(data.years, year, calendar) : null), [writable, year, data.years, calendar])
  const planning = year && !next ? laterPlanningYear(data.years, year) : null
  const nextName = next
    ? localDigits(next.bsYear ? String(next.bsYear) : academicYearLabel({ startDate: yearAfter(next.source.startDate), endDate: yearAfter(next.source.endDate) }, calendar), language)
    : ''
  // Weeks are counted from Sunday: any start inside the weekend gives the same numbers.
  const thisTerm = data.ledger
    ? termAt({ terms: data.terms.map((x) => ({ termId: x.id, name: x.name, startDate: x.start, endDate: x.end })), days: data.ledger.days as never }, today, 0)
    : null
  const sheetTerm = data.terms.find((x) => x.id === termId)
  const sheetOpen = writable && (termId === 'new' || !!sheetTerm)

  const value = (text: string) => (
    <SettingValue readOnly={!writable} onPress={() => open({ manage: true })}>
      {text}
    </SettingValue>
  )

  let body: ReactNode
  if (data.isLoading || (year && !data.termsRead && !data.termsFailed)) body = <SettingsSkeleton />
  else if (data.error || data.termsFailed) body = <ErrorState title={t('year.loadFailed')} onRetry={data.retry} />
  else if (!year) {
    body = (
      <div className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
        <b>{t('year.firstRun.title')}</b>
        {canEditCalendar && (
          <button type="button" className="ef-btn filled touch" onClick={() => open({ view: 'start' })}>
            {t('year.firstRun.start')}
          </button>
        )}
      </div>
    )
  } else {
    const name = yearName(year, calendar, language)
    const closed = data.ledger ? yearFigures(data.ledger, today).closed : null
    body = (
      <>
        <SettingsSection title={t('year.drawn.theYear')}>
          <SettingsRules>
            <SettingsRule icon={Calendar}>
              {sentence(t('year.drawn.runs', { year: name, from: '[[from]]', to: '[[to]]' }), { from: value(date(year.startDate)), to: value(date(year.endDate)) })}
            </SettingsRule>
            {data.terms.length > 0 && (
              <SettingsRule icon={Layers}>
                {sentence(t('year.drawn.has', { terms: '[[terms]]' }), { terms: value(t('year.terms', { count: data.terms.length, n: n(data.terms.length) })) })}
              </SettingsRule>
            )}
            {data.ledger && closed !== null && (
              <SettingsRule icon={CalendarOff}>
                {t('year.drawn.daysOff', { closed: n(closed), school: n(data.ledger.instructionalDays) })}{' '}
                <Link to="/calendar" className="ef-tlink">
                  {t('year.drawn.openCalendar')}
                </Link>
              </SettingsRule>
            )}
          </SettingsRules>
        </SettingsSection>
        <SettingsSection title={t('year.drawn.terms')}>
          {data.terms.length === 0 ? (
            <button type="button" className="ef-btn gray touch" onClick={() => open(writable ? { term: 'new' } : { manage: true })}>
              {t(writable ? 'year.drawn.addTerm' : 'year.drawn.seePlanner')}
            </button>
          ) : (
            <ul role="list" className="m-0 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0">
              {data.terms.map((term) => {
                const exams = term.examStart && term.examEnd ? { start: term.examStart, end: term.examEnd } : term.examOnCalendar
                const line = [
                  range(term.start, term.end),
                  exams ? t('year.drawn.exams', { range: range(exams.start, exams.end) }) : null,
                  term.start <= today && today <= term.end ? t('year.drawn.now') : null,
                ].filter(Boolean)
                const days = data.ledger ? schoolDaysBetween(data.ledger, term.start, term.end) : null
                return (
                  <li key={term.id} className="border-t border-[rgb(var(--separator))] first:border-t-0">
                    <button
                      type="button"
                      onClick={() => open(writable ? { term: term.id } : { manage: true })}
                      className={`flex min-h-14 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-2 text-left font-[inherit] text-phone-subhead leading-[1.45] text-[rgb(var(--text-primary))] ${focusRingInset}`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <b className="text-base leading-5.5 font-medium">{term.name}</b>
                        <small className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{line.join(' · ')}</small>
                      </span>
                      {days !== null && <span className="tabular-nums text-[rgb(var(--text-secondary))]">{t('year.terms.days', { count: days, n: n(days) })}</span>}
                      <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {writable && data.terms.length > 0 && (
            <button type="button" className="ef-tlink mx-2! mt-1 mb-0 inline-flex items-center gap-1.5 text-phone-subhead! leading-[1.35] font-semibold! text-tint-ink!" onClick={() => open({ term: 'new' })}>
              <Plus aria-hidden="true" className="h-4.5 w-4.5" />
              {t('year.drawn.addTerm')}
            </button>
          )}
          {thisTerm && <SettingsFoot>{t('year.drawn.week', { week: n(thisTerm.week), term: thisTerm.name.charAt(0).toLocaleLowerCase() + thisTerm.name.slice(1) })}</SettingsFoot>}
          {/* Someone who changes nothing has no value to press, so this is their way to the whole year. */}
          {!writable && (
            <SettingsFoot>
              <button type="button" className="ef-tlink mx-0! px-0!" onClick={() => open({ manage: true })}>
                {t('year.drawn.seePlanner')}
              </button>
            </SettingsFoot>
          )}
        </SettingsSection>
        {(next || planning) && (
          <SettingsSection title={t('year.drawn.nextYear')}>
            <SettingsRules>
              <SettingsRule icon={CalendarPlus}>
                {planning ? (
                  <>
                    {t('year.drawn.planning', { year: yearName(planning, calendar, language) })}{' '}
                    <SettingValue onPress={() => open({ year: planning.id })}>{t('year.drawn.show')}</SettingValue>
                  </>
                ) : (
                  <>
                    {t('year.drawn.nextNotSetUp', { year: nextName })} <SettingValue onPress={() => open({ manage: true })}>{t('year.drawn.setUp')}</SettingValue>
                  </>
                )}
              </SettingsRule>
            </SettingsRules>
          </SettingsSection>
        )}
        {!canEditCalendar && <ReadOnlyLine>{t('year.drawn.readOnly')}</ReadOnlyLine>}
      </>
    )
  }

  return (
    <SettingsPage
      busy={data.isLoading}
      head={
        <>
          <PageHead title={t('year.title')} className={phone ? '[&>div]:mt-0 [&>div]:mb-0' : '[&>div]:mb-0'} />
          <PageSchoolLine className={phone ? '[&>button]:mt-2.75' : 'hidden touch:flex'} />
          <p className="mt-1 mb-5 text-sm leading-5 text-[rgb(var(--text-secondary))] phone:mt-3.5 phone:mb-4 phone:text-phone-subhead phone:leading-5.5">{activeSchool?.name}</p>
        </>
      }
    >
      {body}
      {sheetOpen && year && (
        <TermSheet
          key={termId}
          schoolId={schoolId}
          year={year}
          yearName={yearName(year, calendar, language)}
          term={sheetTerm ?? null}
          terms={data.terms}
          ledger={data.ledger}
          calendar={calendar}
          language={language}
          today={today}
          onClose={closeSheet}
        />
      )}
    </SettingsPage>
  )
}
