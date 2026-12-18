/**
 * All schools (/schools, shell-schools-all-schools): the organization admin's
 * morning across two or more schools, at every width.
 *
 * - One line about the group today: students marked of enrolled, fees
 *   collected of billed. A figure shows only when every listed school gave it.
 * - The lead names the school that needs the admin first and why, in words,
 *   with one filled button that switches to it with the job open.
 * - Also waiting: every other school that needs the admin, each naming its school.
 * - Schools: one row per school, needs you first, then by name; only the
 *   school that needs you first has its figures in ink. Past ten schools the
 *   rows are the table kit with status presets and the district dropdown.
 *
 * Figures come from the hub's one reader (useSchoolPulses, at most ten schools).
 */
import { useCallback, useMemo, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ClipboardCheck, PenLine } from 'lucide-react'
import type { School } from '@edforge/types'
import { Button, DataTable, GroupedList, ListRow, MobilePageFrame, OfflineBanner, PageShell, Skeleton, Who, useBreakpoint, useTableUrlState, type ListSearch, type TableSheet } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useCanAccess } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useHomeGreeting } from '../../hooks/useHomeGreeting'
import { HUB_FIGURES_MAX, useSchoolPulses, type SchoolPulse } from '../../hooks/useSchoolPulses'
import { useSettings } from '../../lib/shell-context'
import { cn } from '../../lib/utils'
import { ATTENDANCE_BOARD_HREF } from '../../lib/today-moments'
import { Monogram } from '../layout/SchoolSwitcher'
import { logoOf } from '../../lib/school-logo'
import { groupTotals, orderSchools, pulseNeedsYou } from './hub'

const TODAY = '/home'
const EXAMS = '/academics/exams'

type Need = {
  school: School
  pulse: SchoolPulse
  job: 'attendance' | 'marks'
  count: number
  exam?: string
}

function needOf(school: School, pulse: SchoolPulse | undefined): Need | null {
  const m = pulse?.moment
  if (!pulse || !m || !pulseNeedsYou(pulse)) return null
  if (m.kind === 'attendance_open') return { school, pulse, job: 'attendance', count: m.total - m.taken }
  if (m.kind === 'marks_due')
    return {
      school,
      pulse,
      job: 'marks',
      count: m.total - m.entered,
      exam: m.exam,
    }
  return null
}

/** "Janata" for Janata Secondary School: the word a leader calls the school by. */
const shortOf = (name: string) => name.trim().split(/\s+/)[0] ?? name

function useWords() {
  const { t, i18n } = useTranslation('dashboard')
  const settings = useSettings()
  const { formatWhole } = useCurrency(settings, {
    platformLanguage: i18n.language,
  })
  const num = (n: number) => localDigits(n, i18n.language)
  const pct = (r: number) => `${num(Math.round(r))}%`
  const inToday = (p: SchoolPulse | undefined) => {
    if (!p) return null
    if (p.today.status === 'no_school') return t('allSchools.noSchool')
    if (p.today.status !== 'ready' || p.today.total === 0 || p.today.rate == null) return null
    return pct(p.today.rate)
  }
  const feesPaid = (p: SchoolPulse | undefined) => (p?.money?.rate == null ? null : pct(p.money.rate))
  const students = (p: SchoolPulse | undefined) => p?.students?.enrolled ?? p?.studentsInYear ?? null
  const waiting = (n: Need | null) =>
    !n
      ? null
      : n.job === 'attendance'
        ? t('allSchools.notMarked', { count: n.count, n: num(n.count) })
        : t('allSchools.marksDue', {
            exam: n.exam,
            count: n.count,
            n: num(n.count),
          })
  const short = (n: Need | null) => (!n ? null : t(n.job === 'attendance' ? 'allSchools.rowNotMarked' : 'allSchools.rowMarksDue', { count: n.count, n: num(n.count) }))
  return {
    t,
    num,
    pct,
    money: formatWhole,
    inToday,
    feesPaid,
    students,
    waiting,
    short,
  }
}

export function AllSchools() {
  const { t, num, pct, money, inToday, feesPaid, students, waiting, short } = useWords()
  const navigate = useNavigate()
  const layout = useBreakpoint()
  const phone = layout === 'phone'
  const canSeeMoney = useCanAccess('billing')
  const { date } = useHomeGreeting()
  const { schools, activeSchoolId, isTransitioning, choose } = useSchoolChoices()

  const running = useMemo(() => schools.filter((s) => s.status !== 'setup'), [schools])
  const figureIds = useMemo(
    () =>
      [...running]
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, HUB_FIGURES_MAX)
        .map((s) => s.id),
    [running],
  )
  const seen = useMemo(() => new Set(figureIds), [figureIds])
  const pulses = useSchoolPulses(figureIds, seen, canSeeMoney)
  const settled = figureIds.length > 0 && figureIds.every((id) => pulses[id]?.settled)
  const ordered = useMemo(() => orderSchools(running, pulses, settled), [running, pulses, settled])
  const totals = useMemo(() => groupTotals(figureIds, pulses, canSeeMoney), [figureIds, pulses, canSeeMoney])
  const many = schools.length > HUB_FIGURES_MAX

  const needs = useMemo(() => (settled ? ordered.map((s) => needOf(s, pulses[s.id])).filter((n): n is Need => !!n) : []), [ordered, pulses, settled])
  const lead = !many ? needs[0] : undefined
  const behindOnFees = useMemo(() => {
    const rated = figureIds.map((id) => ({ id, rate: pulses[id]?.money?.rate })).filter((x): x is { id: string; rate: number } => x.rate != null)
    if (rated.length < 2) return null
    return rated.reduce((a, b) => (b.rate < a.rate ? b : a)).id
  }, [figureIds, pulses])

  const go = (id: string, href: string) => {
    if (id !== activeSchoolId) choose(id)
    void navigate({ href })
  }
  const jobHref = (n: Need) => (n.job === 'attendance' ? ATTENDANCE_BOARD_HREF : EXAMS)

  const figline = (
    <p className="m-0 text-phone-subhead leading-6 text-text-secondary">
      {totals.marked && (
        <>
          <b className="font-semibold text-text-primary">
            {t('allSchools.ofCount', {
              a: num(totals.marked.marked),
              b: num(totals.marked.enrolled),
            })}
          </b>{' '}
          {t('allSchools.studentsIn', {
            count: running.length,
            n: num(running.length),
          })}
        </>
      )}
      {totals.marked && totals.fees && ' · '}
      {totals.fees && (
        <>
          <b className="font-semibold text-text-primary">{money(totals.fees.collected)}</b> {t('allSchools.feesIn', { billed: money(totals.fees.billed) })}
          {totals.fees.rate != null && ` (${pct(totals.fees.rate)})`}
        </>
      )}
      {!totals.marked &&
        !totals.fees &&
        t('allSchools.schoolCount', {
          count: schools.length,
          n: num(schools.length),
        })}
    </p>
  )

  const leadSection = lead && (
    <section aria-labelledby="as-lead" className="flex flex-col gap-2">
      <h2 id="as-lead" className="m-0 font-display text-2xl font-semibold leading-8 text-text-primary">
        {t('allSchools.needsFirst', { school: shortOf(lead.school.name) })}
      </h2>
      <p className="m-0 max-w-3xl text-phone-subhead leading-6 text-text-secondary">
        {waiting(lead)}
        {behindOnFees === lead.school.id && lead.pulse.money?.rate != null && ` ${t('allSchools.behindOnFees', { school: shortOf(lead.school.name), pct: pct(lead.pulse.money.rate) })}`}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2 phone:flex-col phone:items-stretch">
        <Button disabled={isTransitioning} onClick={() => go(lead.school.id, jobHref(lead))}>
          {lead.job === 'attendance'
            ? t('allSchools.seeClasses', {
                count: lead.count,
                n: num(lead.count),
                school: shortOf(lead.school.name),
              })
            : t('allSchools.seeMarks', { school: shortOf(lead.school.name) })}
        </Button>
        <Button variant="ghost" className="text-tint-ink" disabled={isTransitioning} onClick={() => go(lead.school.id, TODAY)}>
          {t('allSchools.openToday', { school: shortOf(lead.school.name) })}
        </Button>
      </div>
    </section>
  )

  const rest = lead ? needs.slice(1) : needs
  const waitingList = rest.length > 0 && (
    <Section id="as-waiting" title={t(many ? 'allSchools.needsYou' : 'allSchools.alsoWaiting')}>
      <GroupedList aria-label={t(many ? 'allSchools.needsYou' : 'allSchools.alsoWaiting')}>
        {rest.map((n) => (
          <ListRow
            key={n.school.id}
            icon={n.job === 'attendance' ? ClipboardCheck : PenLine}
            iconTone={n.job === 'attendance' ? 'blue' : 'violet'}
            title={waiting(n)}
            subtitle={n.school.name}
            truncate
            disabled={isTransitioning}
            value={phone ? undefined : <span className="rounded-full bg-tint-soft px-3.5 py-2 text-sm font-semibold text-tint-ink">{t('allSchools.seeAt', { school: shortOf(n.school.name) })}</span>}
            onPress={() => go(n.school.id, jobHref(n))}
          />
        ))}
      </GroupedList>
    </Section>
  )

  const figure = (value: string | null, unit: string, ink: boolean) => (
    <span className="flex w-20 flex-col items-end">
      <b className={cn('text-base font-semibold tabular-nums leading-5', ink ? 'text-text-primary' : 'text-text-secondary')}>{value ?? '—'}</b>
      <span className="text-xs leading-4 text-text-secondary">{unit}</span>
    </span>
  )
  const first = lead?.school.id
  const list = (
    <Section id="as-schools" title={t('allSchools.schools')}>
      <GroupedList aria-label={t('allSchools.schools')}>
        {[...ordered, ...schools.filter((s) => s.status === 'setup')].map((s) => {
          const p = pulses[s.id]
          const n = needOf(s, p)
          const sub = [
            s.address?.district,
            students(p) != null &&
              t('allSchools.students', {
                count: students(p)!,
                n: num(students(p)!),
              }),
          ]
            .filter(Boolean)
            .join(' · ')
          return (
            <ListRow
              key={s.id}
              leading={<Monogram name={s.name} logoUrl={logoOf(s)} className="h-9 w-9 rounded-lg" />}
              title={s.name}
              subtitle={s.status === 'setup' ? t('allSchools.settingUp') : sub}
              disabled={isTransitioning}
              value={
                phone ? undefined : (
                  <span className="flex items-center gap-6">
                    {s.status !== 'setup' && figure(inToday(p), t('allSchools.inToday'), s.id === first)}
                    {s.status !== 'setup' && canSeeMoney && figure(feesPaid(p), t('allSchools.feesPaid'), s.id === first)}
                    <span className={cn('w-44 text-end', n ? 'text-text-primary' : 'text-text-secondary')}>{short(n) ?? t('allSchools.nothingWaiting')}</span>
                  </span>
                )
              }
              onPress={() => go(s.id, TODAY)}
            />
          )
        })}
      </GroupedList>
    </Section>
  )

  const body = (
    <div className="flex flex-col gap-6">
      <OfflineBanner />
      {figline}
      {leadSection}
      {waitingList}
      {many ? <SchoolsTable schools={schools} pulses={pulses} onOpen={(s) => go(s.id, TODAY)} words={{ inToday, feesPaid, students, waiting, num }} /> : list}
    </div>
  )

  if (phone) {
    return (
      <MobilePageFrame chrome="root" title={t('allSchools.title')}>
        <p className="m-0 mb-4 text-phone-subhead text-text-secondary">{date}</p>
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <PageShell as="div" variant="dataTable" data-page="schools" className="flex flex-col gap-5">
      <header className="flex flex-col gap-1">
        <h1 className="ef-ltitle m-0">{t('allSchools.title')}</h1>
        <p className="m-0 text-phone-subhead text-text-secondary">{date}</p>
      </header>
      {body}
    </PageShell>
  )
}

type Words = Pick<ReturnType<typeof useWords>, 'inToday' | 'feesPaid' | 'students' | 'waiting' | 'num'>

/** Past ten schools: the table kit, needs you first, district as a dropdown (SC-10). */
function SchoolsTable({ schools, pulses, onOpen, words }: { schools: School[]; pulses: Record<string, SchoolPulse>; onOpen: (s: School) => void; words: Words }) {
  const { t } = useTranslation('dashboard')
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const districts = useMemo(() => [...new Set(schools.map((s) => s.address?.district).filter((d): d is string => !!d))].sort(), [schools])
  const sheet: TableSheet<School> = {
    id: 'shell.schools.admin',
    job: {
      brings: 'Every school and what each needs today.',
      decides: 'Which school to step into first.',
      next: 'Open the school, with the job already open.',
    },
    label: t('allSchools.schools'),
    noun: t('allSchools.school'),
    rowId: (s) => s.id,
    lead: {
      id: 'school',
      label: t('allSchools.school'),
      name: (s) => s.name,
      cell: (s) => <Who face={<Monogram name={s.name} logoUrl={logoOf(s)} className="h-9 w-9 rounded-lg" />} name={s.name} sub={s.address?.district} />,
    },
    columns: [
      {
        id: 'students',
        label: t('allSchools.colStudents'),
        cell: (s) => (words.students(pulses[s.id]) != null ? words.num(words.students(pulses[s.id])!) : '—'),
      },
      {
        id: 'today',
        label: t('allSchools.colToday'),
        cell: (s) => words.inToday(pulses[s.id]) ?? '—',
      },
      {
        id: 'fees',
        label: t('allSchools.colFees'),
        cell: (s) => words.feesPaid(pulses[s.id]) ?? '—',
      },
      {
        id: 'needs',
        label: t('allSchools.colNeeds'),
        cell: (s) => <NeedsCell text={words.waiting(needOf(s, pulses[s.id]))} setup={s.status === 'setup' ? t('allSchools.settingUp') : null} nothing={t('allSchools.nothing')} />,
      },
    ],
    phone: {
      face: (s) => <Monogram name={s.name} logoUrl={logoOf(s)} className="h-9 w-9 rounded-lg" />,
      title: (s) => s.name,
      sub: (s) => s.address?.district,
      value: (s) => words.waiting(needOf(s, pulses[s.id])),
    },
    search: {
      placeholder: t('allSchools.search'),
      label: t('allSchools.searchLabel'),
    },
    presets: {
      key: 'show',
      all: t('allSchools.all'),
      choices: [
        { value: 'needs', label: t('allSchools.needsYou') },
        { value: 'setup', label: t('allSchools.settingUpPreset') },
        { value: 'closed', label: t('allSchools.noSchool') },
      ],
    },
    filters: [
      {
        key: 'district',
        label: t('allSchools.district'),
        all: t('allSchools.all'),
        choices: districts.map((d) => ({ value: d, label: d })),
      },
    ],
    rowTap: 'record',
  }
  const goSearch = useCallback(
    (next: ListSearch) =>
      void navigate({
        to: '/schools',
        search: ((prev: Record<string, unknown>) => ({
          ...prev,
          ...next,
        })) as never,
        replace: true,
      }),
    [navigate],
  )
  const url = useTableUrlState(raw, goSearch, sheet)
  const kindOf = (s: School) => (s.status === 'setup' ? 'setup' : pulses[s.id]?.today.status === 'no_school' ? 'closed' : needOf(s, pulses[s.id]) ? 'needs' : null)
  const counts = useMemo(() => {
    const c: Record<string, number> = {
      '': schools.length,
      needs: 0,
      setup: 0,
      closed: 0,
    }
    for (const s of schools) {
      const k = kindOf(s)
      if (k) c[k] += 1
    }
    return c
  }, [schools, pulses])
  const q = url.query.q?.trim().toLowerCase()
  const district = url.filter('district')
  const rows = schools
    .filter(
      (s) => (!url.preset || kindOf(s) === url.preset) && (!district || s.address?.district === district) && (!q || s.name.toLowerCase().includes(q) || s.address?.district?.toLowerCase().includes(q)),
    )
    .sort((a, b) => (kindOf(a) === 'needs' ? 0 : 1) - (kindOf(b) === 'needs' ? 0 : 1) || a.name.localeCompare(b.name))
  return (
    <Section id="as-schools" title={t('allSchools.schools')}>
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={url.narrowed ? undefined : counts}
        total={schools.length}
        onOpen={(s) => s && onOpen(s)}
        state={rows.length ? null : 'filtered'}
        sortOnDevice
      />
    </Section>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="m-0 font-display text-lg font-semibold leading-6.5 text-text-primary">
        {title}
      </h2>
      {children}
    </section>
  )
}

function NeedsCell({ text, setup, nothing }: { text: string | null; setup: string | null; nothing: string }): ReactNode {
  if (setup) return <span className="text-text-secondary">{setup}</span>
  if (text) return <span className="text-state-warning-fg">{text}</span>
  return <span className="text-text-tertiary">{nothing}</span>
}

/** The page's shape while the schools load. */
export function AllSchoolsSkeleton() {
  return (
    <PageShell as="div" variant="dataTable" className="flex flex-col gap-5" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </PageShell>
  )
}
