/**
 * Start a school year (SET-B3): the DeskFirstRun guided form on tablet and
 * desktop (name and dates, terms on the month ribbon, holidays from the
 * archetype's list, the school week; the summary rail with its checks and
 * Ed-Fi record) and PhoneFirstYear on phones (the year and "Fill in for me",
 * with Start school year as the dock's action). The writes are
 * useStartFirstYear's; when a step after the year fails, the page says what
 * was saved and opens the year to finish it.
 */
import { useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, Check, LayoutGrid, PartyPopper, School } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolDateRange, localDigits, weekdayName } from '@edforge/date-utils'
import { readApiError, readDomainCode } from '@edforge/api-client'
import {
  Button,
  CheckList,
  ErrorSummary,
  FormStep,
  GroupedList,
  GuidedFormLayout,
  InlineAlert,
  ListRow,
  LockedValue,
  MobilePageFrame,
  OptionCardGroup,
  Skeleton,
  StatusWord,
  SummaryRail,
  SummaryRecord,
  Switch,
  type CheckItem,
  type FormStepState,
} from '@edforge/ui'
import { MonthRibbon, TermBars } from '@edforge/ui/components/scheduling/MonthRibbon'
import { Input } from '@edforge/ui/forms'
import { cn } from '@/lib/utils'
import type { PlanCalendar, PlanYear } from './plan'
import { useHolidaySeedList, type HolidayBody } from './holidays'
import { bsYearOn } from './nextYear'
import { DateField, WriteError } from './fields'
import { weekText } from './view'
import {
  MAX_BLOCK_DAYS,
  chosenHolidays,
  countSchoolDays,
  defaultDates,
  firstYearProblems,
  partlySaved,
  presetTerms,
  ribbonYear,
  seedChoices,
  termDates,
  useStartFirstYear,
  type FirstYearDraft,
  type FirstYearProblem,
  type StartedFirstYear,
  type TermPreset,
} from './firstYearPlan'

export interface FirstYearProps {
  schoolId: string
  years: readonly PlanYear[]
  /** The school week now (Sunday = 0). */
  week: readonly number[]
  /** Organization admins change the week while no year is open. */
  canChangeWeek: boolean
  archetype: string
  calendar: PlanCalendar
  language: string
  today: string
  phone: boolean
  onCancel: () => void
  onStarted: (yearId: string) => void
}

const SAME = (a: readonly number[], b: readonly number[]) => [...a].sort().join() === [...b].sort().join()
const PROBLEM_FIELD: Record<FirstYearProblem, string> = {
  name: 'first-year-name',
  datesRequired: 'first-year-dates',
  datesOrder: 'first-year-dates',
  overlap: 'first-year-dates',
  termsShort: 'first-year-terms',
  termName: 'first-year-terms',
  week: 'first-year-week',
}

function useFirstYear(props: FirstYearProps) {
  const { t } = useTranslation('calendar')
  const k = (key: string, o?: Record<string, unknown>) => t(`year.firstYear.${key}`, o)
  const { calendar, language } = props
  const n = (v: number) => localDigits(String(v), language)
  const names = {
    four: [k('termNames.first'), k('termNames.second'), k('termNames.third'), k('termNames.final')],
    three: [k('termNames.first'), k('termNames.second'), k('termNames.final')],
    two: [k('termNames.halfYearly'), k('termNames.final')],
  }
  const [draft, setDraft] = useState<FirstYearDraft>(() => ({
    ...defaultDates(props.years, props.today, calendar),
    preset: 'four',
    terms: presetTerms('four', names),
    useSeed: true,
    off: [],
    week: [...props.week],
  }))
  const [tried, setTried] = useState(false)
  const start = useStartFirstYear(props.schoolId, calendar)
  const set = (patch: Partial<FirstYearDraft>) => {
    start.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }
  const setPreset = (preset: TermPreset) => set({ preset, terms: presetTerms(preset, names) })

  const bsYear = calendar === 'bikram_sambat' && draft.start ? bsYearOn(draft.start) : null
  const seeds = useHolidaySeedList(props.archetype, bsYear, !!bsYear)
  const seed = seeds.data?.seed ?? null
  const choices = seedChoices(seed, draft.start, draft.end)
  const chosen = chosenHolidays(choices, draft)
  const bodies: HolidayBody[] = chosen.map((c) => c.body)
  const terms = termDates(draft.terms, draft, calendar)
  const checkWeek = props.canChangeWeek && !props.phone
  const problems = firstYearProblems({ ...draft, week: checkWeek || draft.week.length ? draft.week : [0] }, props.years, terms)
  const tooLong = draft.useSeed ? choices.filter((c) => c.tooLong) : []
  const weekChanged = props.canChangeWeek && !SAME(draft.week, props.week)
  const days = draft.week.length && draft.start && draft.end && draft.end > draft.start ? countSchoolDays(draft.start, draft.end, draft.week, bodies) : null
  const yearName = draft.name.trim() ? localDigits(draft.name.trim(), language) : ''

  const problemText = (p: (typeof problems)[number]) => k(`problems.${p.problem}`, { year: p.year })
  const shown = tried ? problems : problems.filter((p) => p.problem === 'datesOrder' || p.problem === 'overlap' || p.problem === 'termsShort')
  const has = (...keys: FirstYearProblem[]) => shown.some((p) => keys.includes(p.problem))

  const run = () =>
    start.mutate(
      { draft, terms, holidays: bodies, week: weekChanged ? draft.week : null },
      {
        onSuccess: (result) => {
          if (partlySaved(result)) return
          toast.success(k('result.started', { year: yearName }), result.existed > 0 ? { description: k('result.kept', { count: result.existed, n: n(result.existed) }) } : undefined)
          props.onStarted(result.yearId)
        },
      },
    )

  const submit = () => {
    setTried(true)
    if (problems.length || start.isPending) return
    run()
  }

  /** Runs the same setup again: what already saved comes back as it is, so only the missing parts are written (#1723). */
  const retry = () => {
    if (!start.isPending) run()
  }

  return { t, k, n, draft, set, setPreset, names, bsYear, seeds, seed, choices, chosen, bodies, terms, problems, shown, has, problemText, tooLong, days, yearName, start, submit, retry, tried }
}

type Form = ReturnType<typeof useFirstYear>

/** The days a year runs, in the school's calendar with the AD days beside them. */
function rangeText(from: string, to: string, calendar: PlanCalendar, language: string) {
  return from && to && to >= from ? formatSchoolDateRange(from, to, 'long', { calendar, language }) : ''
}

export function FirstYearForm(props: FirstYearProps) {
  const form = useFirstYear(props)
  const outcome = form.start.data && partlySaved(form.start.data) ? form.start.data : null
  if (props.phone) return <PhoneFirstYear props={props} form={form} outcome={outcome} />
  return <DeskFirstYear props={props} form={form} outcome={outcome} />
}

function DeskFirstYear({ props, form, outcome }: { props: FirstYearProps; form: Form; outcome: StartedFirstYear | null }) {
  const navigate = useNavigate()
  const { k, t, n, draft, set, shown, has, problemText, start } = form
  const { calendar, language } = props
  const stepState = (...keys: FirstYearProblem[]): FormStepState =>
    form.tried && form.problems.some((p) => keys.includes(p.problem)) ? 'error' : 'idle'
  const stateLabels = { done: k('stepDone'), error: k('stepError') }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <button
        type="button"
        onClick={() => void navigate({ to: '/academics/setup' } as never)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {k('back')}
      </button>
      <h1 className="mt-2 flex flex-wrap items-center gap-3 text-3xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">
        {k('title')}
        <StatusWord tone="neutral" label={k('newChip')} />
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">{k('lede')}</p>

      {outcome ? (
        <div className="mt-6 max-w-3xl">
          <Outcome props={props} form={form} outcome={outcome} />
        </div>
      ) : (
        <form
          noValidate
          className="mt-6"
          aria-label={k('title')}
          onSubmit={(e) => {
            e.preventDefault()
            form.submit()
          }}
        >
          <GuidedFormLayout rail={<Rail props={props} form={form} />}>
            {form.tried && form.problems.length > 0 && (
              <ErrorSummary
                title={k('errorSummary', { count: form.problems.length, n: n(form.problems.length) })}
                errors={form.problems.map((p) => ({ fieldId: PROBLEM_FIELD[p.problem], message: problemText(p) }))}
              />
            )}
            <WriteError error={start.error} />

            <FormStep number={1} title={k('steps.dates.title')} description={k('steps.dates.description')} state={stepState('name', 'datesRequired', 'datesOrder', 'overlap')} stateLabels={stateLabels}>
              <div id="first-year-dates" className="grid gap-3 md:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="first-year-name" className="text-sm font-medium text-[rgb(var(--text-secondary))]">
                    {k('name')}
                  </label>
                  <Input id="first-year-name" value={draft.name} maxLength={20} invalid={has('name')} onChange={(e) => set({ name: e.target.value })} className="min-h-11 text-base" />
                  <span className="text-sm text-[rgb(var(--text-tertiary))]">{k('nameHelp')}</span>
                </div>
                <DateField label={k('starts')} value={draft.start} onChange={(v) => set({ start: v })} calendar={calendar} language={language} today={props.today} invalid={has('datesRequired', 'datesOrder', 'overlap')} />
                <DateField label={k('ends')} value={draft.end} onChange={(v) => set({ end: v })} calendar={calendar} language={language} today={props.today} invalid={has('datesRequired', 'datesOrder', 'overlap')} />
              </div>
              <Problems items={shown.filter((p) => PROBLEM_FIELD[p.problem] !== 'first-year-terms' && PROBLEM_FIELD[p.problem] !== 'first-year-week')} text={problemText} />
            </FormStep>

            <FormStep id="first-year-terms" number={2} title={k('steps.terms.title')} description={k('steps.terms.description')} state={stepState('termsShort', 'termName')} stateLabels={stateLabels}>
              <TermsStep props={props} form={form} />
            </FormStep>

            <FormStep number={3} title={k('steps.holidays.title')} description={k('steps.holidays.description')} optionalLabel={k('optional')} stateLabels={stateLabels}>
              <HolidaysStep form={form} />
            </FormStep>

            <FormStep id="first-year-week" number={4} title={k('steps.week.title')} description={k('steps.week.description')} state={stepState('week')} stateLabels={stateLabels}>
              {props.canChangeWeek ? (
                <WeekChips form={form} language={language} />
              ) : (
                <LockedValue label={k('week.label')} value={weekText([...props.week], language, t) || t('year.week.notSet')} reason={k('week.locked')} />
              )}
              <Problems items={shown.filter((p) => p.problem === 'week')} text={problemText} />
              <p className="m-0 text-sm text-[rgb(var(--text-tertiary))]">{k('week.note')}</p>
            </FormStep>
          </GuidedFormLayout>
        </form>
      )}
    </div>
  )
}

function Problems({ items, text }: { items: Form['shown']; text: Form['problemText'] }) {
  return (
    <>
      {items.map((p) => (
        <p key={p.problem} role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
          {text(p)}
        </p>
      ))}
    </>
  )
}

function TermsStep({ props, form }: { props: FirstYearProps; form: Form }) {
  const { k, n, draft, set, setPreset, names, terms, bodies } = form
  const { calendar, language } = props
  const bsYear = ribbonYear(draft, calendar)
  const breaksIn = (from: string, to: string) =>
    bodies.filter((b) => b.eventType === 'break' && from <= b.date && b.date <= to).map((b) => b.name)
  const options = (['four', 'three', 'two', 'later'] as const).map((preset) => ({
    value: preset,
    title: k(`presets.${preset}`),
    hint: k(`presets.${preset}Hint`),
    visual: <TermBars terms={presetTerms(preset, names)} className="mt-2" />,
  }))
  return (
    <>
      <OptionCardGroup label={k('presets.label')} options={options} value={draft.preset} onChange={(v) => setPreset(v as TermPreset)} accent="teal" className="grid-cols-2 sm:grid-cols-4" />
      {draft.preset === 'later' ? (
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('termLater')}</p>
      ) : bsYear ? (
        <MonthRibbon
          bsYear={bsYear}
          terms={draft.terms}
          onChange={(next) => set({ terms: next })}
          countSchoolDays={draft.week.length ? (from, to) => countSchoolDays(from, to, draft.week, bodies) : undefined}
          termNote={(_, i) => {
            const term = terms[i]
            const found = term ? breaksIn(term.start, term.end) : []
            return found.length ? k('termBreaks', { names: found.join(', ') }) : null
          }}
        />
      ) : (
        <ul aria-label={k('steps.terms.title')} className="m-0 flex list-none flex-col gap-2 p-0">
          {terms.map((term, i) => (
            <li key={draft.terms[i]!.id} className="grid items-center gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
              <Input
                aria-label={k('termName', { n: n(i + 1) })}
                value={draft.terms[i]!.name}
                onChange={(e) => set({ terms: draft.terms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
                className="min-h-11 text-base"
              />
              <span className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{rangeText(term.start, term.end, calendar, language)}</span>
            </li>
          ))}
        </ul>
      )}
      <Problems items={form.shown.filter((p) => p.problem === 'termsShort' || p.problem === 'termName')} text={form.problemText} />
      {draft.preset !== 'later' && <InlineAlert variant="info">{k('termNote')}</InlineAlert>}
    </>
  )
}

const VISIBLE_HOLIDAYS = 8

function HolidaysStep({ form }: { form: Form }) {
  const { k, t, n, draft, set, seeds, seed, choices } = form
  const [all, setAll] = useState(false)
  if (!form.bsYear || seeds.data?.appliedFallback === 'none' || (seeds.isSuccess && !seed)) {
    return <InlineAlert variant="info">{k('holidays.none')}</InlineAlert>
  }
  if (seeds.isPending) return <Skeleton className="h-24 w-full" />
  if (seeds.isError || !seed) {
    return (
      <InlineAlert variant="warning">
        {k('holidays.failed')}{' '}
        <Button variant="ghost" className="min-h-11" onClick={() => void seeds.refetch()}>
          {k('holidays.retry')}
        </Button>
      </InlineAlert>
    )
  }
  const usable = choices.filter((c) => !c.tooLong)
  const totalDays = usable.reduce((sum, c) => sum + c.days, 0)
  const off = new Set(draft.off)
  const shownChoices = all ? choices : choices.slice(0, VISIBLE_HOLIDAYS)
  const toggle = (key: string) => set({ off: off.has(key) ? draft.off.filter((x) => x !== key) : [...draft.off, key] })
  return (
    <>
      <OptionCardGroup
        label={k('steps.holidays.title')}
        value={draft.useSeed ? 'seed' : 'empty'}
        onChange={(v) => set({ useSeed: v === 'seed' })}
        className="grid-cols-2"
        options={[
          { value: 'seed', title: k('holidays.list', { archetype: seed.archetype, year: n(seed.bsYear) }), hint: k('holidays.listHint', { count: usable.length, n: n(usable.length), days: n(totalDays) }) },
          { value: 'empty', title: k('holidays.empty'), hint: k('holidays.emptyHint') },
        ]}
      />
      {draft.useSeed && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <StatusWord tone={seed.source.status === 'confirmed' ? 'success' : 'warning'} label={t(`year.publicHolidays.status.${seed.source.status}`)} />
            {seeds.data?.appliedFallback === 'country' && <span className="text-sm text-[rgb(var(--text-secondary))]">{k('holidays.country')}</span>}
          </div>
          <div role="group" aria-label={k('holidays.label')} className="flex flex-wrap gap-2">
            {shownChoices.map((c) => {
              const on = !c.tooLong && !off.has(c.key)
              return (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={on}
                  disabled={c.tooLong}
                  title={c.tooLong ? k('holidays.tooLong', { max: n(MAX_BLOCK_DAYS) }) : undefined}
                  onClick={() => toggle(c.key)}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold',
                    on
                      ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
                      : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
                    c.tooLong && 'cursor-not-allowed opacity-60',
                  )}
                >
                  {on && <Check className="h-4 w-4" aria-hidden="true" />}
                  {c.body.name}
                  {c.days > 1 && <span className="text-xs font-medium opacity-80">· {k('holidays.days', { count: c.days, n: n(c.days) })}</span>}
                </button>
              )
            })}
            {choices.length > VISIBLE_HOLIDAYS && (
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setAll((v) => !v)}
                className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-[rgb(var(--tint-ink))]"
              >
                {all ? k('holidays.fewer') : k('holidays.more', { n: n(choices.length - VISIBLE_HOLIDAYS) })}
              </button>
            )}
          </div>
          {form.tooLong.length > 0 && (
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
              {k('holidays.tooLongList', { names: form.tooLong.map((c) => c.body.name).join(', '), max: n(MAX_BLOCK_DAYS) })}
            </p>
          )}
        </>
      )}
    </>
  )
}

function WeekChips({ form, language }: { form: Form; language: string }) {
  const { k, draft, set } = form
  return (
    <div role="group" aria-label={k('week.label')} className="flex flex-wrap gap-2">
      {[0, 1, 2, 3, 4, 5, 6].map((d) => {
        const on = draft.week.includes(d)
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            aria-label={weekdayName(d, language)}
            onClick={() => set({ week: on ? draft.week.filter((x) => x !== d) : [...draft.week, d].sort((a, b) => a - b) })}
            className={cn(
              'inline-flex min-h-11 min-w-14 items-center justify-center rounded-full border px-3 text-sm font-semibold',
              on
                ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
                : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
            )}
          >
            {weekdayName(d, language, 'short')}
          </button>
        )
      })}
    </div>
  )
}

function IconRow({ icon, tone, children }: { icon: ReactNode; tone: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-sm text-[rgb(var(--text-primary))]">
      <span aria-hidden="true" className={cn('grid h-7 w-7 flex-none place-items-center rounded-lg', tone)}>
        {icon}
      </span>
      {children}
    </span>
  )
}

function Rail({ props, form }: { props: FirstYearProps; form: Form }) {
  const { k, t, n, draft, terms, chosen, problems, days, yearName, start } = form
  const { calendar, language } = props
  const overlap = problems.find((p) => p.problem === 'overlap')
  const datesOk = !!draft.start && !!draft.end && draft.end > draft.start
  const hasCurrent = props.years.some((y) => y.isCurrent)
  const closedDays = chosen.reduce((sum, c) => sum + c.days, 0)
  const checks: CheckItem[] = [
    { id: 'overlap', status: !datesOk ? 'pending' : overlap ? 'error' : 'ok', label: overlap ? k('problems.overlap', { year: overlap.year }) : k('rail.checks.overlap') },
    ...(draft.preset === 'later'
      ? [{ id: 'terms', status: 'pending' as const, label: k('rail.checks.termsLater') }]
      : [
          { id: 'cover', status: problems.some((p) => p.problem === 'termsShort') ? ('error' as const) : datesOk ? ('ok' as const) : ('pending' as const), label: k('rail.checks.cover') },
          { id: 'apart', status: datesOk ? ('ok' as const) : ('pending' as const), label: k('rail.checks.apart') },
        ]),
    ...(form.tooLong.length
      ? [{ id: 'long', status: 'warn' as const, label: k('rail.checks.tooLong', { count: form.tooLong.length, n: n(form.tooLong.length), max: n(MAX_BLOCK_DAYS) }) }]
      : []),
    { id: 'exams', status: 'pending', label: k('rail.checks.exams') },
  ]
  const statusLabels = { ok: k('rail.status.ok'), warn: k('rail.status.warn'), error: k('rail.status.error'), pending: k('rail.status.pending') }
  return (
    <SummaryRail
      label={k('rail.label')}
      hero={
        <span
          aria-hidden="true"
          className="grid h-15 w-15 flex-none place-items-center rounded-2xl bg-[linear-gradient(135deg,rgb(var(--area-academics-mark)),rgb(var(--area-academics)))] text-[rgb(var(--text-inverted))] shadow-[0_6px_16px_rgb(var(--area-academics)/0.35)]"
        >
          <CalendarDays className="h-8 w-8" strokeWidth={2} />
        </span>
      }
      eyebrow={k('rail.eyebrow')}
      title={yearName ? k('rail.title', { year: yearName }) : k('rail.untitled')}
      preview={
        <>
          <span className="flex flex-wrap gap-1.5">
            <StatusWord tone="neutral" label={k('rail.planning')} />
            {!hasCurrent && <StatusWord tone="success" label={k('rail.current')} />}
          </span>
          {datesOk && (
            <IconRow icon={<CalendarDays className="h-4 w-4" />} tone="bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]">
              {rangeText(draft.start, draft.end, calendar, language)}
            </IconRow>
          )}
          <IconRow icon={<LayoutGrid className="h-4 w-4" />} tone="bg-[rgb(var(--area-finance-soft))] text-[rgb(var(--area-finance-ink))]">
            {terms.length ? k('rail.terms', { count: terms.length, n: n(terms.length) }) : k('rail.noTerms')}
          </IconRow>
          <IconRow icon={<PartyPopper className="h-4 w-4" />} tone="bg-[rgb(var(--cal-holiday-bg))] text-[rgb(var(--cal-holiday-fg))]">
            {chosen.length ? k('rail.holidays', { count: chosen.length, n: n(chosen.length) }) : k('rail.noHolidays')}
          </IconRow>
          {days !== null && (
            <IconRow icon={<School className="h-4 w-4" />} tone="bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
              {k('rail.days', { count: days, n: n(days), week: weekText(draft.week, language, t) })}
            </IconRow>
          )}
        </>
      }
      checksTitle={k('rail.ready')}
      checks={<CheckList label={k('rail.ready')} items={checks} statusLabels={statusLabels} />}
      recordTitle={k('rail.record')}
      record={
        <SummaryRecord
          rows={[
            { term: 'SchoolYear', value: yearName || '—' },
            { term: 'Session', value: k('rail.records.session') },
            { term: 'GradingPeriod', value: terms.length ? n(terms.length) : k('rail.records.none') },
            { term: 'CalendarDate', value: closedDays ? k('rail.records.dates', { count: closedDays, n: n(closedDays) }) : k('rail.records.none') },
          ]}
        />
      }
      actions={
        <>
          <Button type="submit" className="min-h-11" isLoading={start.isPending}>
            <Check className="h-4.5 w-4.5" strokeWidth={2.6} aria-hidden="true" />
            {k('submit')}
          </Button>
          <StartProgressLine form={form} />
          <Button type="button" variant="outline" className="min-h-11" onClick={props.onCancel} disabled={start.isPending}>
            {k('cancel')}
          </Button>
        </>
      }
      actionsTone="tint"
      footnote={
        <span className="inline-flex items-center gap-1.5">
          <ArrowRight className="h-3.5 w-3.5 text-[rgb(var(--tint-ink))]" aria-hidden="true" />
          {k('rail.next')}
        </span>
      }
    />
  )
}

/** While the year starts, which write it is on: the year, the terms, the holidays one by one, then the week. */
function StartProgressLine({ form, className }: { form: Form; className?: string }) {
  const { k, n } = form
  const p = form.start.progress
  if (!form.start.isPending || !p) return null
  const text = 'done' in p ? k(`progress.${p.step}`, { done: n(p.done + 1), total: n(p.total) }) : k(`progress.${p.step}`)
  return (
    <p role="status" className={cn('m-0 text-sm tabular-nums text-[rgb(var(--text-secondary))]', className)}>
      {text}
    </p>
  )
}

/** What saved and what didn't, after the year itself saved. */
function Outcome({ props, form, outcome }: { props: FirstYearProps; form: Form; outcome: StartedFirstYear }) {
  const { k, n, yearName } = form
  const { calendar, language } = props
  const termsLine = k('result.terms', { saved: n(outcome.terms.saved), total: n(outcome.terms.total) })
  const failedNames = outcome.holidays.failed.map((f) => f.body.name)
  const conflicts = outcome.holidays.failed.filter((f) => readDomainCode(f.error) === 'BLOCK_CONFLICTS_OPERATOR_DATES')
  const firstOther = outcome.holidays.failed.find((f) => readDomainCode(f.error) !== 'BLOCK_CONFLICTS_OPERATOR_DATES')
  const datesOf = (error: unknown) => {
    const details = readApiError(error).payload.details as { conflictingDates?: unknown } | undefined
    const list = Array.isArray(details?.conflictingDates) ? details.conflictingDates.filter((d): d is string => typeof d === 'string') : []
    return list.map((d) => formatSchoolDate(d, 'medium', { calendar, language })).join(', ')
  }
  return (
    <div className="flex flex-col gap-3">
      <InlineAlert variant="warning" title={k('result.partTitle', { year: yearName })}>
        <ul className="m-0 mt-1 flex list-disc flex-col gap-1 ps-5">
          <li>{k('result.yearSaved', { year: yearName })}</li>
          {outcome.terms.total > 0 && <li>{termsLine}</li>}
          {outcome.holidays.total > 0 &&
            (outcome.holidays.skipped ? (
              <li>{k('result.holidaysSkipped')}</li>
            ) : (
              <li>
                {k('result.holidays', { count: outcome.holidays.total, added: n(outcome.holidays.added), total: n(outcome.holidays.total) })}
                {failedNames.length > 0 && ` ${k('result.notAdded', { names: failedNames.join(', ') })}`}
              </li>
            ))}
          {outcome.week && <li>{k(`result.week.${outcome.week.outcome}`)}</li>}
          {outcome.existed > 0 && <li>{k('result.kept', { count: outcome.existed, n: n(outcome.existed) })}</li>}
        </ul>
      </InlineAlert>
      {outcome.terms.error !== undefined && <WriteError error={outcome.terms.error} />}
      {conflicts.map((f) => (
        <InlineAlert key={`${f.body.date}-${f.body.name}`} variant="info" title={k('result.conflictTitle', { name: f.body.name })}>
          {k('result.conflict', { dates: datesOf(f.error) })}
        </InlineAlert>
      ))}
      {firstOther && <WriteError error={firstOther.error} />}
      {outcome.week?.error !== undefined && <WriteError error={outcome.week.error} />}
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('result.finish')}</p>
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" onClick={form.retry} isLoading={form.start.isPending} disabled={form.start.isPending}>
          {k('result.retry')}
        </Button>
        <Button variant="secondary" className="min-h-11" onClick={() => props.onStarted(outcome.yearId)} disabled={form.start.isPending}>
          {k('result.show', { year: yearName })}
        </Button>
      </div>
    </div>
  )
}

function PhoneFirstYear({ props, form, outcome }: { props: FirstYearProps; form: Form; outcome: StartedFirstYear | null }) {
  const { k, n, draft, set, seeds, seed, choices, start, shown, problemText } = form
  const { calendar, language } = props
  const usable = choices.filter((c) => !c.tooLong)
  const totalDays = usable.reduce((sum, c) => sum + c.days, 0)
  const noList = !form.bsYear || seeds.data?.appliedFallback === 'none' || (seeds.isSuccess && !seed)
  const range = rangeText(draft.start, draft.end, calendar === 'bikram_sambat' ? 'gregorian' : calendar, language)
  return (
    <MobilePageFrame
      chrome="pushed"
      title={k('phone.title')}
      titleDisplay="hidden"
      back={{ label: k('cancel'), chevron: false, onPress: props.onCancel }}
      primaryAction={
        outcome
          ? { label: k('result.show', { year: form.yearName }), icon: ArrowRight, onPress: () => props.onStarted(outcome.yearId) }
          : { label: k('submit'), icon: Check, onPress: form.submit, enabled: !start.isPending }
      }
    >
      {outcome ? (
        <Outcome props={props} form={form} outcome={outcome} />
      ) : (
        <div className="flex flex-col gap-2">
          <StartProgressLine form={form} className="px-4" />
          <WriteError error={start.error} />
          <GroupedList header={k('phone.yearGroup')} footer={range ? k('phone.range', { range }) : k('phone.noOverlap')}>
            <li className="flex min-h-12 items-center gap-3 px-4 py-2">
              <label htmlFor="first-year-name-phone" className="flex-1 text-base text-[rgb(var(--text-primary))]">
                {k('name')}
              </label>
              <Input id="first-year-name-phone" value={draft.name} maxLength={20} onChange={(e) => set({ name: e.target.value })} className="min-h-11 w-40 text-end text-base" />
            </li>
            <li className="flex flex-col gap-3 border-t border-[rgb(var(--separator))] px-4 py-3">
              <DateField label={k('starts')} value={draft.start} onChange={(v) => set({ start: v })} calendar={calendar} language={language} today={props.today} />
              <DateField label={k('ends')} value={draft.end} onChange={(v) => set({ end: v })} calendar={calendar} language={language} today={props.today} />
            </li>
          </GroupedList>
          {shown.map((p) => (
            <p key={p.problem} role="alert" className="m-0 px-4 text-sm text-[rgb(var(--state-danger-fg))]">
              {problemText(p)}
            </p>
          ))}
          <GroupedList header={k('phone.fill')}>
            <ListRow
              title={k('phone.fourTerms')}
              subtitle={k('phone.fourTermsSub')}
              control={<Switch aria-label={k('phone.fourTerms')} checked={draft.preset === 'four'} onChange={(on) => form.setPreset(on ? 'four' : 'later')} />}
            />
            {noList ? (
              <ListRow title={k('phone.holidaysNone')} subtitle={k('holidays.none')} />
            ) : seed ? (
              <ListRow
                title={k('phone.holidays', { archetype: seed.archetype })}
                subtitle={k('phone.holidaysSub', { count: usable.length, n: n(usable.length), days: n(totalDays) })}
                control={<Switch aria-label={k('phone.holidays', { archetype: seed.archetype })} checked={draft.useSeed} onChange={(on) => set({ useSeed: on })} />}
              />
            ) : (
              <ListRow title={k('phone.holidaysNone')} subtitle={seeds.isError ? k('holidays.failed') : undefined} />
            )}
          </GroupedList>
        </div>
      )}
    </MobilePageFrame>
  )
}
