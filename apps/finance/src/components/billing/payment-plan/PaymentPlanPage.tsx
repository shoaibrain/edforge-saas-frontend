/**
 * Set up a payment plan (review screen "Set up a payment plan", F-7). Route:
 * /finance/accounts/:studentId/plan/new.
 *
 * One idea: split what a family owes into parts they can actually keep. The
 * plan starts from how this family has really paid (the five months before
 * this one), each choice of parts shows its amount, one line says whether it
 * fits and whether it is all paid before the next term begins, and the parts
 * fall monthly on the 5th of the school's calendar. Wide screens put the form
 * on the left and the timeline, the parts and the action on the right.
 *
 * Who sets it up: the principal or an admin. An accountant or vice principal
 * works out the parts and passes them on (Shoaib, 17 Dec: they propose, the
 * principal approves); the request itself waits on the server (gap C).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { AlertTriangle, CalendarDays, Check, ChevronLeft, Clock, Loader2, Receipt } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, Input, Skeleton, cn, useIsPhone, useOnlineStatus, useTaskFrame } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useIsConcessionApprover } from '@edforge/abac'
import { extractApiErrorCode } from '../../../lib/api-validation-errors'
import { useCreateInstalmentPlan } from '@edforge/finance-services'
import type { InstalmentPlanView } from '@aibrains/shared-types'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { dayLabel, monthName, monthShort, type CalendarKind } from '../../../lib/finance'
import { amountInputValue, parseAmountInput, sanitizeAmountInput } from '../../../utils/amount'
import { adShort } from '../../../lib/finance/calendar'
import { PART_CHOICES, datesInRange, partAmount, partDates, partsBalance, planFit, splitParts, type Rhythm } from './plan-model'
import { usePaymentPlan } from './usePaymentPlan'

const REFUSALS = new Set([
  'INSTALMENT_PLAN_NOTHING_OWED',
  'INSTALMENT_PLAN_COUNT_OUT_OF_RANGE',
  'INSTALMENT_PLAN_AMOUNT_NOT_POSITIVE',
  'INSTALMENT_PLAN_AMOUNT_NOT_WHOLE_PAISA',
  'INSTALMENT_PLAN_DATE_INVALID',
  'INSTALMENT_PLAN_DATES_NOT_ASCENDING',
  'INSTALMENT_PLAN_DATE_OUT_OF_RANGE',
  'INSTALMENT_PLAN_TOTAL_EXCEEDS_BALANCE',
])

const CARD = 'rounded-2xl bg-[rgb(var(--background-secondary))] ring-1 ring-inset ring-[rgb(var(--separator))]'
const SOFT = 'text-[rgb(var(--text-secondary))]'

type Lang = 'en' | 'ne'

function ordinal(day: number, lang: Lang, num: (n: number) => string): string {
  if (lang === 'ne') return num(day)
  const rule = new Intl.PluralRules('en', { type: 'ordinal' }).select(day)
  return `${day}${{ one: 'st', two: 'nd', few: 'rd' }[rule as 'one' | 'two' | 'few'] ?? 'th'}`
}

export function PaymentPlanPage() {
  const { studentId } = useParams({ strict: false }) as { studentId: string }
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  return <PaymentPlan key={`${schoolId}:${studentId}`} schoolId={schoolId} studentId={studentId} />
}

function PaymentPlan({ schoolId, studentId }: { schoolId: string; studentId: string }) {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentPlan.${key}`, vals(o))
  const lang: Lang = /^ne/i.test(i18n.language) ? 'ne' : 'en'
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const online = useOnlineStatus()
  const settings = useFinanceSettings()
  const { formatWhole, format } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (Number.isInteger(n) ? formatWhole(n) : format(n))
  const figures = useMemo(() => new Intl.NumberFormat(lang === 'ne' ? 'ne-NP' : settings.locale || 'en-US', { maximumFractionDigits: 2 }), [lang, settings.locale])
  const figure = (n: number) => figures.format(n)
  const grouping = useMemo(() => new Intl.NumberFormat(lang === 'ne' ? 'en-IN' : settings.locale || 'en-US', { maximumFractionDigits: 0 }), [lang, settings.locale])
  // A part's amount is typed as digits; it reads with the school's grouping (18,600) and goes back to digits on typing.
  const grouped = (raw: string) => {
    const [whole = '', ...rest] = raw.split('.')
    return whole === '' ? raw : `${grouping.format(Number(whole))}${rest.length ? `.${rest.join('')}` : ''}`
  }
  const sets = useIsConcessionApprover(schoolId)
  const data = usePaymentPlan(schoolId, studentId)
  const create = useCreateInstalmentPlan(schoolId)
  const { kind, today, account, rhythm, nextTerm, activePlan } = data
  const owed = account?.balance ?? 0
  const name = account?.studentFullName || account?.studentName || ''
  // The shell's trail names the student, not the id in the address.
  useEffect(() => {
    if (name) window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: studentId, label: name } }))
  }, [studentId, name])

  const [count, setCount] = useState<number>(4)
  const [amounts, setAmounts] = useState<string[]>([])
  const [done, setDone] = useState<InstalmentPlanView | null>(null)
  const [refused, setRefused] = useState<string | null>(null)

  useEffect(() => {
    setAmounts(splitParts(owed, count).map(amountInputValue))
  }, [owed, count])

  const parts = amounts.map((a) => parseAmountInput(a))
  const dates = useMemo(() => partDates(today, count, kind), [today, count, kind])
  const balance = partsBalance(parts, owed)
  const fit = parts.length ? planFit(parts, dates, rhythm, nextTerm?.startDate ?? null) : null
  const day = (iso: string) => dayLabel(iso, kind, lang)
  const valid = parts.length === count && parts.every((p) => p > 0) && balance.over === 0 && datesInRange(today, dates)

  const back = () => void navigate({ to: '/accounts/$studentId', params: { studentId } })
  const send = async () => {
    if (!valid || !sets || !online || create.isPending) return
    setRefused(null)
    try {
      const plan = await create.mutateAsync({ studentId, instalments: dates.map((dueDate, i) => ({ dueDate, amount: parts[i]! })) })
      setDone(plan)
    } catch (err) {
      const code = extractApiErrorCode(err) ?? ''
      setRefused(REFUSALS.has(code) ? k(`refused.${code}`) : k('refused.failed'))
    }
  }

  const shellBar = useTaskFrame({
    title: k('title'),
    onCancel: back,
  })

  if (data.error) {
    return (
      <Frame title={k('title')} sub={k('sub')} shellBar={shellBar} onBack={back} backLabel={name || k('back')}>
        <div role="alert" className={cn(CARD, 'flex flex-col items-start gap-3 p-5')}>
          <p className="m-0 font-semibold text-[rgb(var(--text-primary))]">{k('loadFailed')}</p>
          <Button variant="secondary" onClick={data.refetch}>{k('retry')}</Button>
        </div>
      </Frame>
    )
  }

  if (data.isLoading) return <Frame title={k('title')} sub={k('sub')} shellBar={shellBar} onBack={back} backLabel={name || k('back')}><PlanSkeleton phone={isPhone} /></Frame>

  if (done || activePlan) {
    return (
      <Frame title={k('title')} sub={null} shellBar={shellBar} onBack={back} backLabel={name || k('back')}>
        <PlanInEffect plan={(done ?? activePlan)!} fresh={!!done} studentId={studentId} money={money} day={day} k={k} num={num} />
      </Frame>
    )
  }

  if (!account || owed <= 0) {
    return (
      <Frame title={k('title')} sub={k('sub')} shellBar={shellBar} onBack={back} backLabel={name || k('back')}>
        <div className={cn(CARD, 'p-5')}>
          <p className="m-0 text-[rgb(var(--text-primary))]">{account ? k('nothingOwed') : k('noAccount')}</p>
        </div>
      </Frame>
    )
  }

  const who = (
    <div className="flex items-center gap-3">
      <Avatar decorative name={name} size="md" src={personPicture('student', studentId)} />
      <div className="min-w-0">
        <div className="font-semibold text-[rgb(var(--text-primary))]">{name}</div>
        <div className={cn('text-sm', SOFT)}>
          {[account.gradeLevel ? t('studentAccount.page.grade', { grade: account.gradeLevel }) : null, k('owes', { amount: money(owed) }), account.daysLate && account.daysLate > 0 ? k('late', { count: account.daysLate }) : null].filter(Boolean).join(' · ')}
        </div>
      </div>
    </div>
  )

  const notes = (
    <>
      {!sets && (
        <Note icon={<Clock className="h-4 w-4" aria-hidden="true" />}>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('setsLead')}</b> {k('sets')}
        </Note>
      )}
      {!online && (
        <Note icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />} role="status">
          <b className="font-semibold text-[rgb(var(--text-primary))]">{k('offlineLead')}</b> {k('offline')}
        </Note>
      )}
    </>
  )

  const choices = (
    <div className="flex flex-col gap-2">
      <span id="plan-parts-label" className={cn('text-sm font-medium', SOFT)}>{k('howMany')}</span>
      <div role="radiogroup" aria-labelledby="plan-parts-label" className="flex gap-1 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
        {PART_CHOICES.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={p === count}
            onClick={() => setCount(p)}
            className={cn(
              'flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
              p === count ? 'bg-[rgb(var(--background-secondary))] shadow-sm' : 'hover:bg-[rgb(var(--background-secondary)/0.5)]',
            )}
          >
            <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{k('parts', { count: p })}</b>
            <small className={cn('text-xs tabular-nums', SOFT)}>{k('each', { amount: money(partAmount(owed, p)) })}</small>
          </button>
        ))}
      </div>
      {fit && <FitLine fit={fit} rhythm={rhythm} term={nextTerm} money={money} day={day} k={k} />}
      <p className={cn('m-0 text-sm', SOFT)}>{k('monthly')}</p>
    </div>
  )

  const schedule = (
    <div className="flex flex-col gap-2">
      <span className={cn('text-sm font-medium', SOFT)}>{k('partsTitle')}</span>
      <ol className={cn(CARD, 'm-0 list-none divide-y divide-[rgb(var(--separator))] overflow-hidden p-0')}>
        {dates.map((d, i) => (
          <li key={d} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-sm font-bold text-[rgb(var(--text-secondary))]">{num(i + 1)}</span>
            <span className="flex-1">
              <span className="block text-[rgb(var(--text-primary))]">{day(d)}</span>
              {kind === 'bs' && <small className="block text-xs text-[rgb(var(--text-tertiary))]">{adShort(d, lang)}</small>}
            </span>
            <Input
              aria-label={k('partAmount', { n: i + 1 })}
              inputMode="decimal"
              value={grouped(amounts[i] ?? '')}
              onChange={(e) => setAmounts((prev) => prev.map((v, j) => (j === i ? sanitizeAmountInput(e.target.value.replaceAll(',', ''), v) : v)))}
              className="w-28 border-transparent bg-[rgb(var(--background-tertiary))] font-semibold tabular-nums hover:bg-[rgb(var(--background-tertiary))] [&_input]:text-right"
            />
          </li>
        ))}
      </ol>
    </div>
  )

  const problem =
    balance.over > 0 ? (
      <Problem title={k('sumTitle', { sum: money(balance.sum) })} body={k('over', { over: money(balance.over) })} />
    ) : balance.short > 0 ? (
      <Problem title={k('sumTitle', { sum: money(balance.sum) })} body={k('short', { short: money(balance.short) })} action={{ label: k('addToLast'), onPress: () => setAmounts((prev) => prev.map((v, j) => (j === prev.length - 1 ? amountInputValue(parseAmountInput(v) + balance.short) : v))) }} />
    ) : null

  const refusal = refused && (
    <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">{refused}</p>
  )

  const timeline = <Timeline owed={owed} parts={parts} dates={dates} term={nextTerm} kind={kind} lang={lang} money={money} day={day} k={k} figure={figure} />

  const action = sets && (
    <Button className="w-full" disabled={!valid || !online || create.isPending} onClick={() => void send()}>
      {create.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
      {k('send')}
    </Button>
  )
  const summary = k('summary', { count, amount: money(owed), date: dates[0] ? day(dates[0]) : '' })

  if (isPhone) {
    return (
      <Frame title={k('title')} sub={null} shellBar={shellBar} onBack={back} backLabel={name || k('back')}>
        <div className="flex flex-col gap-5">
          {who}
          {notes}
          <FamilyRhythm rhythm={rhythm} kind={kind} lang={lang} money={money} k={k} figure={figure} ordinal={(n) => ordinal(n, lang, num)} />
          {choices}
          {schedule}
          {problem}
          {refusal}
          {timeline}
          {sets && (
            <div className="flex flex-col gap-2.5">
              <span className={cn('text-center text-sm', SOFT)}>{summary}</span>
              {refusal}
              {action}
            </div>
          )}
        </div>
      </Frame>
    )
  }

  return (
    <Frame title={k('title')} sub={k('sub')} shellBar={shellBar} onBack={back} backLabel={name || k('back')}>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex flex-col gap-5">
          {who}
          {notes}
          <FamilyRhythm rhythm={rhythm} kind={kind} lang={lang} money={money} k={k} figure={figure} ordinal={(n) => ordinal(n, lang, num)} />
          {choices}
          {problem}
        </div>
        <div className="flex flex-col gap-5">
          {timeline}
          {schedule}
          <div className={cn(CARD, 'flex flex-col gap-2.5 p-3.5')}>
            <span className={cn('text-sm', SOFT)}>{summary}</span>
            {refusal}
            {action}
          </div>
        </div>
      </div>
    </Frame>
  )
}

type K = (key: string, o?: Record<string, unknown>) => string

function Frame({ title, sub, shellBar, onBack, backLabel, children }: { title: string; sub: string | null; shellBar: boolean; onBack: () => void; backLabel: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-5 sm:px-6">
      {!shellBar && (
        <header className="flex flex-col items-start gap-1">
          <button type="button" onClick={onBack} className="-ml-1 inline-flex items-center gap-0.5 rounded text-sm font-medium text-[rgb(var(--tint))] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            {backLabel}
          </button>
          <div>
            <h1 className="m-0 text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))]">{title}</h1>
            {sub && <p className={cn('m-0 mt-1 text-sm', SOFT)}>{sub}</p>}
          </div>
        </header>
      )}
      {children}
    </div>
  )
}

function Note({ icon, children, role }: { icon: ReactNode; children: ReactNode; role?: 'status' }) {
  return (
    <p role={role} className={cn('m-0 flex items-start gap-2 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 py-2.5 text-sm', SOFT)}>
      <span className="mt-0.5 flex-none">{icon}</span>
      <span>{children}</span>
    </p>
  )
}

function Problem({ title, body, action }: { title: string; body: string; action?: { label: string; onPress: () => void } }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3">
      <b className="font-semibold text-[rgb(var(--state-warning-fg))]">{title}</b>
      <span className="text-sm text-[rgb(var(--text-primary))]">{body}</span>
      {action && (
        <button type="button" onClick={action.onPress} className="text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
          {action.label}
        </button>
      )}
    </div>
  )
}

function FamilyRhythm({ rhythm, kind, lang, money, k, figure, ordinal }: { rhythm: Rhythm; kind: CalendarKind; lang: Lang; money: (n: number) => string; k: K; figure: (n: number) => string; ordinal: (n: number) => string }) {
  // A 390px phone gives each of the five tiles about 50px: the short month name, and the day may wrap.
  const phone = useIsPhone()
  const missed = rhythm.months.filter((m) => m.amount === 0).map((m) => monthName(m.month, kind, lang))
  const total = rhythm.months.reduce((sum, m) => sum + m.amount, 0)
  const lead =
    rhythm.usual === null
      ? k('rhythm.none')
      : !rhythm.steady
        ? k('rhythm.few', { count: rhythm.paidMonths, amount: money(total) })
        : rhythm.daySpan && rhythm.daySpan[0] !== rhythm.daySpan[1]
        ? k('rhythm.usualSpan', { amount: money(rhythm.usual), from: ordinal(rhythm.daySpan[0]), to: ordinal(rhythm.daySpan[1]) })
        : rhythm.daySpan
          ? k('rhythm.usualDay', { amount: money(rhythm.usual), day: ordinal(rhythm.daySpan[0]) })
          : k('rhythm.usual', { amount: money(rhythm.usual) })
  return (
    <section aria-labelledby="plan-rhythm" className={cn(CARD, 'px-4 py-3.5')}>
      <h2 id="plan-rhythm" className={cn('m-0 text-sm font-semibold', SOFT)}>{k('rhythm.title')}</h2>
      <p className="m-0 mb-3 mt-1 text-base leading-6 text-[rgb(var(--text-primary))]">
        {lead}
        {rhythm.usual !== null && missed.length > 0 && ` ${k('rhythm.missed', { months: missed.join(', ') })}`}
      </p>
      <ol className="m-0 grid list-none grid-cols-5 gap-1 p-0 sm:gap-1.5">
        {rhythm.months.map((m) => {
          const paid = m.amount > 0
          const days = [...new Set(m.days)].sort((a, b) => a - b)
          return (
            <li
              key={`${m.month.year}-${m.month.month}`}
              className={cn('flex min-w-0 flex-col gap-px rounded-lg px-1.5 py-2 sm:px-2.5', paid ? 'bg-[rgb(var(--background-tertiary))]' : 'ring-1 ring-inset ring-[rgb(var(--separator))]')}
            >
              <span className={cn('truncate text-xs', SOFT)}>{phone ? monthShort(m.month, kind, lang) : monthName(m.month, kind, lang)}</span>
              <b className="truncate text-base font-semibold tabular-nums text-[rgb(var(--text-primary))]">{paid ? figure(m.amount) : '—'}</b>
              <small className={cn('text-xs leading-4', SOFT)}>{paid ? k('rhythm.on', { day: ordinal(days[0]!) }) : k('rhythm.nothing')}</small>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function FitLine({ fit, rhythm, term, money, day, k }: { fit: NonNullable<ReturnType<typeof planFit>>; rhythm: Rhythm; term: { name: string; startDate: string } | null; money: (n: number) => string; day: (iso: string) => string; k: K }) {
  const [icon, tone, text] =
    fit.kind === 'tooMuch'
      ? [<AlertTriangle key="i" className="h-4 w-4" aria-hidden="true" />, 'text-[rgb(var(--state-warning-fg))]', k('fit.tooMuch', { amount: money(fit.each) })]
      : fit.kind === 'afterTerm'
        ? [<CalendarDays key="i" className="h-4 w-4" aria-hidden="true" />, 'text-[rgb(var(--text-secondary))]', k('fit.afterTerm', { date: day(fit.lastDate), term: term?.name ?? '', start: term ? day(term.startDate) : '' })]
        : [
            <Check key="i" className="h-4 w-4" aria-hidden="true" />,
            'text-[rgb(var(--state-success-fg))]',
            rhythm.usual === null
              ? k('fit.noHistory', { amount: money(fit.each) })
              : !rhythm.steady
                ? k('fit.fewHistory', { amount: money(fit.each) })
              : fit.beforeTerm && term
                ? k('fit.fits', { amount: money(fit.each), term: term.name })
                : k('fit.fitsNoTerm', { amount: money(fit.each) }),
          ]
  return (
    <p className="m-0 flex items-start gap-1.5 text-sm text-[rgb(var(--text-primary))]">
      <span className={cn('mt-0.5 flex-none', tone)}>{icon}</span>
      <span>{text}</span>
    </p>
  )
}

function Timeline({ owed, parts, dates, term, kind, lang, money, day, k, figure }: { owed: number; parts: number[]; dates: string[]; term: { name: string; startDate: string } | null; kind: CalendarKind; lang: Lang; money: (n: number) => string; day: (iso: string) => string; k: K; figure: (n: number) => string }) {
  const short = (iso: string) => (kind === 'bs' ? day(iso).replace(/\s+\S+$/, '') : adShort(iso, lang))
  const last = dates[dates.length - 1] ?? ''
  const late = !!term && !!last && last >= term.startDate
  const n = parts.length + 1
  return (
    <section aria-labelledby="plan-when" className={cn(CARD, 'px-4 py-4')}>
      <h2 id="plan-when" className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{k('timeline.title')}</h2>
      <p className={cn('m-0 mt-0.5 text-sm', SOFT)}>{k('timeline.sub', { amount: money(owed), count: parts.length })}</p>
      <ol aria-label={k('timeline.aria')} className="relative m-0 mt-5 grid list-none p-0 pt-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        <span aria-hidden="true" className="absolute top-2 h-0.5 rounded bg-[rgb(var(--separator))]" style={{ left: `calc(100% / ${n} / 2)`, right: `calc(100% / ${n} / 2)` }} />
        <li className="relative min-w-0 text-center text-xs leading-4 tabular-nums text-[rgb(var(--text-secondary))]">
          <i className="mx-auto mb-2.5 block h-3 w-3 rounded-full border-2 border-[rgb(var(--text-secondary))] bg-[rgb(var(--text-secondary))]" />
          <b className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{k('timeline.today')}</b>
        </li>
        {parts.map((v, i) => (
          <li key={dates[i] ?? i} className="relative min-w-0 text-center text-xs leading-4 tabular-nums text-[rgb(var(--text-secondary))]">
            <i className="mx-auto mb-2.5 block h-3 w-3 rounded-full border-2 border-[rgb(var(--text-secondary))] bg-[rgb(var(--background-secondary))]" />
            <b className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{figure(v)}</b>
            <span className="block truncate">{dates[i] ? short(dates[i]!) : ''}</span>
          </li>
        ))}
      </ol>
      <p className={cn('m-0 mt-3.5 flex items-start gap-2 border-t border-[rgb(var(--separator))] pt-3 text-sm', late ? 'text-[rgb(var(--state-warning-fg))]' : SOFT)}>
        <Receipt className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
        <span>
          {!term
            ? k('term.none', { date: last ? day(last) : '' })
            : late
              ? k('term.after', { term: term.name, start: day(term.startDate) })
              : k('term.before', { date: day(last), term: term.name, start: day(term.startDate) })}
        </span>
      </p>
    </section>
  )
}

function PlanInEffect({ plan, fresh, studentId, money, day, k, num }: { plan: InstalmentPlanView; fresh: boolean; studentId: string; money: (n: number) => string; day: (iso: string) => string; k: K; num: (n: number) => string }) {
  const first = plan.instalments[0]
  const total = plan.instalments.reduce((s, p) => s + p.amount, 0)
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center">
      {/* guardrail-allow style/icon-in-tile-head: the approved agreed state (accounts/payment-plan) draws the check in a circle */}
      <span className="grid h-16 w-16 place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
        <Check className="h-8 w-8" aria-hidden="true" />
      </span>
      <div>
        <h2 className="m-0 text-xl font-semibold text-[rgb(var(--text-primary))]">{fresh ? k('done.title') : k('active.title')}</h2>
        <p className={cn('m-0 mx-auto mt-1.5 max-w-sm', SOFT)}>
          {fresh
            ? k('done.body', { count: plan.instalments.length, amount: money(total), first: first ? money(first.amount) : '', date: first ? day(first.dueDate) : '' })
            : k('active.body', { date: day(plan.createdAt.slice(0, 10)), count: plan.instalments.length, remaining: money(plan.remaining ?? total) })}
        </p>
      </div>
      <ol className={cn(CARD, 'm-0 w-full max-w-md list-none divide-y divide-[rgb(var(--separator))] overflow-hidden p-0 text-left')}>
        {plan.instalments.map((p) => (
          <li key={p.seq} className="flex min-h-12 items-center gap-3 px-4 py-2">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-sm font-bold text-[rgb(var(--text-secondary))]">{num(p.seq)}</span>
            <span className="flex-1 text-[rgb(var(--text-primary))]">{day(p.dueDate)}</span>
            {p.state && p.state !== 'upcoming' && (
              <span className={cn('text-sm', p.state === 'late' ? 'text-[rgb(var(--state-danger-fg))]' : SOFT)}>{k(`state.${p.state}`)}</span>
            )}
            <span className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(p.amount)}</span>
          </li>
        ))}
      </ol>
      <Link to="/accounts/$studentId" params={{ studentId }} className="text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
        {k('backToAccount')}
      </Link>
    </div>
  )
}

function PlanSkeleton({ phone }: { phone: boolean }) {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl" />)
  if (phone) return <div className="flex flex-col gap-3" aria-busy="true">{rows(4)}</div>
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-[45%]" />
        {rows(5)}
        <Skeleton className="mt-4 h-11 w-full rounded-xl" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-36 w-full rounded-2xl" />
        {rows(4)}
      </div>
    </div>
  )
}
