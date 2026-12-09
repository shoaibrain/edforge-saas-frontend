/**
 * The Schools hub on a tablet or desktop (P-6 board 1, R4-6, W3-I): the
 * phone's hub widened for an organization admin with two or more schools.
 *
 * - Head row: the group and the day, the page's one title, Add a school.
 * - The group band: a head line, a strip with one tile per school, then the
 *   group's figures as columns. A column is drawn only when every listed
 *   school gave its figure, so the band adds up from the rows and a missing
 *   school never reads as a smaller group.
 * - One row per school, needs you first, then by name: card rows on a
 *   tablet, a table on a desktop. A row makes that school active and opens
 *   its Academics, as on the phone.
 * - The group: Organization (Settings keeps the organization's settings),
 *   then the association the tenant's archetype belongs to, if any.
 *
 * The header counts districts from the school records and names them only
 * when every school has one (S12-04, L-25). The association comes from the
 * archetype alone, never from seeded organization or authority data, so a
 * foreign education authority can never appear here (L-26).
 *
 * Figures come from the hub's one reader (useSchoolPulses: the reads Today
 * makes, under the same keys, one gate of four, at most ten schools), so a
 * school's row says what its Today and its Finance say (S12-03, L-21, L-22):
 * attendance by the Today rule, fees paid as the owed model's paid so far.
 * Only a needs-you item is coloured.
 */
import { useMemo, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Building2, ChevronRight, Clock, Landmark, Plus } from 'lucide-react'
import type { School } from '@edforge/types'
import { GroupedList, ListRow, OfflineBanner, PulseBand, PulseSection, Ring, Sparkline, StackBar, StatusBadge, useConstrainedNetwork } from '@edforge/ui'
import { useCanAccess } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { useShellLayout } from '../../../hooks/useShellLayout'
import { useHomeGreeting } from '../../../hooks/useHomeGreeting'
import { useShortMoney } from '../../../hooks/useHomeData'
import { HUB_FIGURES_MAX, useSchoolPulses, type SchoolPulse } from '../../../hooks/useSchoolPulses'
import { useTenant } from '../../../lib/shell-context'
import { cn } from '../../../lib/utils'
import { Monogram } from '../../layout/SchoolSwitcher'
import { logoOf } from '../../../lib/school-logo'
import { associationFor, attendanceLine, districtsOf, groupTotals, orderSchools, pulseNeedsYou, sharedProvince, shortNames } from '../hub'

const ADD_SCHOOL = '/settings/organization/schools/new'
const ORGANIZATION = '/settings/organization'
const OPEN_SCHOOL = '/academics'

const HAIR = 'border-[rgb(var(--border-primary)/0.15)]'

/** Words for one school's figures, shared by the tile, the card row and the table row. */
function useSchoolWords() {
  const { t, i18n } = useTranslation('dashboard')
  const money = useShortMoney()
  const num = (n: number) => localDigits(n, i18n.language)
  const pct = (rate: number) => num(Math.round(rate))

  /** Today's attendance by the Today rule (attendanceLine): marked and classrooms until all are taken, then the share present. */
  const attendance = (p: SchoolPulse | undefined): { line: string; sub?: string } | null => {
    if (!p) return null
    if (p.today.status === 'no_school') return { line: t('phone.schools.noSchool') }
    if (p.today.status === 'failed' || p.today.status === 'refused') return { line: t('phone.schools.unavailable') }
    const day = attendanceLine(p)
    if (!day) return null
    if (day.kind === 'present') {
      return { line: t('phone.schools.wide.present', { rate: pct(day.rate) }), sub: t('phone.schools.wide.allClassrooms', { count: day.total, n: num(day.total) }) }
    }
    if (day.kind === 'marked') {
      return {
        line: t('phone.schools.wide.marked', { marked: num(day.marked), enrolled: num(day.enrolled) }),
        sub: t('phone.schools.wide.classroomsOf', { taken: num(day.taken), total: num(day.total) }),
      }
    }
    return { line: t('phone.schools.wide.classroomsTaken', { taken: num(day.taken), total: num(day.total) }) }
  }

  const fees = (p: SchoolPulse | undefined): string | null => {
    const m = p?.money
    if (!m) return null
    return m.rate === null
      ? t('phone.schools.fees', { collected: money(m.collected), billed: money(m.billed) })
      : t('phone.schools.wide.feesRow', { pct: pct(m.rate), billed: money(m.billed) })
  }

  /** The school's one most urgent thing. */
  const moment = (p: SchoolPulse | undefined): string | null => {
    const m = p?.moment
    if (!m) return null
    if (m.kind === 'attendance_open') {
      const left = m.total - m.taken
      return t('phone.schools.wide.momentOpen', { count: left, n: num(left) })
    }
    if (m.kind === 'attendance_done' || m.kind === 'quiet') return t('phone.schools.momentQuiet')
    return null
  }

  /** The band tile's state: Not marked, "4 of 10 taken" or "93% present". */
  const tile = (p: SchoolPulse | undefined): string | null => {
    if (!p || p.today.status !== 'ready' || p.today.total === 0) return attendance(p)?.line ?? null
    const { taken, total, rate } = p.today
    if (taken === 0) return t('phone.schools.wide.notMarked')
    if (taken >= total && rate != null) return t('phone.schools.wide.present', { rate: pct(rate) })
    return t('phone.schools.wide.tileTaken', { taken: num(taken), total: num(total) })
  }

  return { attendance, fees, moment, tile, num, pct, money }
}

/** The classrooms-taken ring, labelled with its count. */
function ClassroomsRing({ pulse, size = 18 }: { pulse: SchoolPulse | undefined; size?: number }) {
  const { t, i18n } = useTranslation('dashboard')
  if (!pulse || pulse.today.status !== 'ready' || pulse.today.total === 0) return null
  const { taken, total } = pulse.today
  const label = t('phone.schools.wide.classroomsTaken', { taken: localDigits(taken, i18n.language), total: localDigits(total, i18n.language) })
  return <Ring percentage={(taken / total) * 100} size={size} strokeWidth={3} tone="academics" label={label} />
}

/** The last school days as a labelled line; nothing on a constrained network or with fewer than two days. */
function WeekLine({ pulse }: { pulse: SchoolPulse | undefined }) {
  const { t } = useTranslation('dashboard')
  const constrained = useConstrainedNetwork()
  if (!pulse || constrained || pulse.week.length < 2) return null
  return <Sparkline values={pulse.week} tone="academics" width={56} height={16} label={t('phone.schools.wide.week')} />
}

/** The needs-you item, the only coloured thing in a row. */
function NeedsCell({ pulse }: { pulse: SchoolPulse | undefined }) {
  const { t } = useTranslation('dashboard')
  const words = useSchoolWords()
  const text = words.moment(pulse)
  if (!text) return null
  if (pulseNeedsYou(pulse) && pulse?.moment?.kind === 'attendance_open' && pulse.moment.taken === 0) {
    return <StatusBadge tone="warning">{t('phone.schools.wide.notMarked')}</StatusBadge>
  }
  return <span className={cn('text-phone-footnote', pulseNeedsYou(pulse) ? 'font-semibold text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}>{text}</span>
}

function Tiles({ schools, pulses }: { schools: School[]; pulses: Record<string, SchoolPulse> }) {
  const { t } = useTranslation('dashboard')
  const words = useSchoolWords()
  const names = shortNames(schools.map((s) => s.name))
  return (
    <ul aria-label={t('phone.schools.wide.tiles')} className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2 p-0">
      {schools.map((s, i) => {
        const p = pulses[s.id]
        const urgent = pulseNeedsYou(p) && p?.moment?.kind === 'attendance_open' && p.moment.taken === 0
        const state = words.tile(p)
        const done = p && p.today.status === 'ready' && p.today.total > 0 ? p.today.taken / p.today.total : null
        return (
          <li
            key={s.id}
            className={cn(
              'flex min-w-0 flex-col gap-0.5 rounded-xl px-3 py-2',
              urgent ? 'bg-[rgb(var(--background-secondary))] shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-fg))]' : 'bg-[rgb(var(--tint-soft))]',
            )}
          >
            <b title={s.name} className="truncate text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{names[i]}</b>
            {state && <span className={cn('truncate text-xs', urgent ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}>{state}</span>}
            {done !== null && (
              <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-[rgb(var(--track))]">
                <span className="block h-full rounded-full bg-[rgb(var(--tint))]" style={{ width: `${Math.round(done * 100)}%` }} />
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** The group band: head line, one tile per school, then the group's figures. */
function SchoolsBand({ label, schools, pulses, figureIds, withMoney, head }: {
  label: string
  /** The rows, in their order: the band's sums read in the same order ("74 + 272 + 186"). */
  schools: School[]
  pulses: Record<string, SchoolPulse>
  figureIds: ReadonlySet<string>
  withMoney: boolean
  head: ReactNode
}) {
  const { t } = useTranslation('dashboard')
  const words = useSchoolWords()
  const totals = groupTotals(schools.filter((s) => figureIds.has(s.id)).map((s) => s.id), pulses, withMoney)
  const settled = totals.needs !== null
  const needing = schools.filter((s) => pulseNeedsYou(pulses[s.id]))
  const names = new Map(schools.map((s, i) => [s.id, shortNames(schools.map((x) => x.name))[i]]))

  const columns: ReactNode[] = []
  if (totals.students) {
    columns.push(
      <PulseSection
        key="students"
        tone="blue"
        label={t('phone.schools.wide.students')}
        value={words.num(totals.students.total)}
        unit={t('phone.schools.wide.studentsUnit')}
        caption={totals.students.parts.length > 1 ? totals.students.parts.map(words.num).join(' + ') : undefined}
      />,
    )
  }
  if (totals.marked && totals.classrooms) {
    const { marked, enrolled } = totals.marked
    columns.push(
      <PulseSection
        key="attendance"
        tone="teal"
        label={t('phone.schools.wide.attendance')}
        value={words.num(marked)}
        unit={t('phone.schools.wide.markedUnit', { enrolled: words.num(enrolled) })}
        caption={t('phone.schools.wide.classroomsTaken', { taken: words.num(totals.classrooms.taken), total: words.num(totals.classrooms.total) })}
      >
        <StackBar
          label={t('phone.schools.wide.markedBar', { marked: words.num(marked), enrolled: words.num(enrolled) })}
          parts={[{ value: marked, tone: 'done' }, { value: Math.max(0, enrolled - marked), tone: 'rest' }]}
        />
      </PulseSection>,
    )
  } else if (totals.classrooms) {
    columns.push(
      <PulseSection
        key="attendance"
        tone="teal"
        label={t('phone.schools.wide.attendance')}
        value={words.num(totals.classrooms.taken)}
        unit={t('phone.schools.wide.classroomsUnit', { total: words.num(totals.classrooms.total) })}
      />,
    )
  }
  if (totals.fees && totals.fees.rate !== null) {
    columns.push(
      <PulseSection
        key="fees"
        tone="gold"
        label={t('phone.schools.wide.feesPaid')}
        value={t('phone.schools.wide.pct', { pct: words.pct(totals.fees.rate) })}
        unit={t('phone.schools.wide.feesUnit', { billed: words.money(totals.fees.billed) })}
        caption={t('phone.schools.wide.feesCaption', { collected: words.money(totals.fees.collected) })}
      />,
    )
  }
  if (totals.needs !== null) {
    columns.push(
      <PulseSection
        key="needs"
        tone="orange"
        label={t('phone.schools.wide.needsYou')}
        value={words.num(totals.needs)}
        unit={t('phone.schools.wide.items', { count: totals.needs })}
        caption={needing.length > 0 ? needing.map((s) => names.get(s.id)).join(' · ') : t('phone.schools.momentQuiet')}
      />,
    )
  }

  return (
    <PulseBand label={label} head={head} strip={<Tiles schools={schools} pulses={pulses} />}>
      {settled ? columns : <BandSkeleton />}
    </PulseBand>
  )
}

/** The hub's figures while they load; also what /schools shows while the schools load. */
export function BandSkeleton() {
  const { t } = useTranslation('dashboard')
  const bar = 'block rounded-md bg-[rgb(var(--track))]'
  return (
    <div role="status" aria-label={t('phone.schools.wide.loading')} className="grid animate-pulse grid-cols-2 gap-4 px-5 py-4 md:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className="flex flex-col gap-2">
          <span className={`${bar} h-3 w-20`} />
          <span className={`${bar} h-7 w-28`} />
        </span>
      ))}
    </div>
  )
}

interface RowsProps {
  schools: School[]
  pulses: Record<string, SchoolPulse>
  figures: ReadonlySet<string>
  disabled: boolean
  onOpen: (id: string) => void
}

/** Tablet: card rows with the name, today's attendance, fees and the most urgent thing; the week line and the ring at the end. */
function SchoolCards({ schools, pulses, figures, disabled, onOpen }: RowsProps) {
  const { t: tNav } = useTranslation('nav')
  const words = useSchoolWords()
  return (
    <GroupedList aria-label={tNav('phoneTabs.schools')}>
      {schools.map((s) => {
        const p = figures.has(s.id) ? pulses[s.id] : undefined
        const att = words.attendance(p)
        const fees = words.fees(p)
        return (
          <ListRow
            key={s.id}
            leading={<Monogram name={s.name} logoUrl={logoOf(s)} className="h-10 w-10 rounded-xl" />}
            title={
              <>
                <span className="block font-semibold">{s.name}</span>
                {att && <span className="block text-sm font-normal text-[rgb(var(--text-secondary))]">{[att.line, att.sub].filter(Boolean).join(' · ')}</span>}
                {fees && <span className="block text-sm font-normal text-[rgb(var(--text-secondary))]">{fees}</span>}
                <span className="block"><NeedsCell pulse={p} /></span>
              </>
            }
            value={
              <span className="flex items-center gap-3">
                <WeekLine pulse={p} />
                <ClassroomsRing pulse={p} size={22} />
              </span>
            }
            href={OPEN_SCHOOL}
            onPress={() => onOpen(s.id)}
            disabled={disabled}
          />
        )
      })}
    </GroupedList>
  )
}

/** Desktop: the same rows as a table; the school's name is the row's link. */
function SchoolTable({ schools, pulses, figures, disabled, onOpen }: RowsProps) {
  const { t } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const words = useSchoolWords()
  const th = 'px-3 py-2 text-left text-xs font-semibold text-[rgb(var(--text-tertiary))]'
  return (
    <div className="overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))]">
      <table aria-label={tNav('phoneTabs.schools')} className="w-full border-collapse text-phone-footnote tabular-nums">
        <thead>
          <tr className={cn('border-b-[0.5px]', HAIR)}>
            <th scope="col" className={cn(th, 'pl-4')}>{t('phone.schools.wide.colSchool')}</th>
            <th scope="col" className={th}>{t('phone.schools.wide.colAttendance')}</th>
            <th scope="col" className={th}>{t('phone.schools.wide.colWeek')}</th>
            <th scope="col" className={th}>{t('phone.schools.wide.colFees')}</th>
            <th scope="col" className={th}>{t('phone.schools.wide.colNeeds')}</th>
            <th scope="col" className="w-10"><span className="sr-only">{t('phone.schools.wide.colSchool')}</span></th>
          </tr>
        </thead>
        <tbody>
          {schools.map((s) => {
            const p = figures.has(s.id) ? pulses[s.id] : undefined
            const att = words.attendance(p)
            const fees = words.fees(p)
            return (
              <tr
                key={s.id}
                onClick={() => !disabled && onOpen(s.id)}
                className={cn('cursor-pointer border-b-[0.5px] last:border-b-0 hover:bg-[rgb(var(--background-tertiary))]', HAIR, disabled && 'opacity-60')}
              >
                <td className="py-2.5 pl-4 pr-3">
                  <span className="flex items-center gap-3">
                    <Monogram name={s.name} logoUrl={logoOf(s)} className="h-9 w-9 rounded-full" />
                    <a
                      href={OPEN_SCHOOL}
                      aria-disabled={disabled || undefined}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return
                        e.preventDefault()
                        e.stopPropagation()
                        if (!disabled) onOpen(s.id)
                      }}
                      className="rounded-md text-phone-subhead font-semibold text-[rgb(var(--text-primary))] no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
                    >
                      {s.name}
                    </a>
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {att && (
                    <span className="flex items-center gap-2">
                      <ClassroomsRing pulse={p} />
                      <span>
                        <span className="block text-[rgb(var(--text-primary))]">{att.line}</span>
                        {att.sub && <span className="block text-xs text-[rgb(var(--text-secondary))]">{att.sub}</span>}
                      </span>
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5"><WeekLine pulse={p} /></td>
                <td className="px-3 py-2.5 text-[rgb(var(--text-primary))]">{fees}</td>
                <td className="px-3 py-2.5"><NeedsCell pulse={p} /></td>
                <td className="pr-3 text-[rgb(var(--text-tertiary))]"><ChevronRight className="h-4 w-4" aria-hidden="true" /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/**
 * The group: Organization keeps the organization's settings (schools,
 * districts, admins); schools still setting up fold into one row there.
 */
function GroupPanel({ schoolsLine, settingUp, association, province }: { schoolsLine: string; settingUp: School[]; association: string | null; province: string | null }) {
  const { t, i18n } = useTranslation('dashboard')
  const navigate = useNavigate()
  const n = settingUp.length
  return (
    <GroupedList header={t('phone.schools.wide.group')}>
      {n > 0 && (
        <ListRow
          icon={Clock}
          title={t('phone.schools.settingUp', { count: n, n: localDigits(n, i18n.language) })}
          subtitle={n === 1 ? settingUp[0].name : undefined}
          href={ORGANIZATION}
          onPress={() => void navigate({ to: ORGANIZATION })}
        />
      )}
      <ListRow
        icon={Building2}
        iconTone="blue"
        title={t('phone.schools.wide.organization')}
        subtitle={t('phone.schools.wide.inSettings', { schools: schoolsLine })}
        href={ORGANIZATION}
        onPress={() => void navigate({ to: ORGANIZATION })}
      />
      {association && (
        <ListRow
          icon={Landmark}
          iconTone="violet"
          title={t('phone.schools.wide.association')}
          subtitle={[association, province].filter(Boolean).join(' · ')}
          value={t('phone.schools.wide.member')}
          accessory="none"
        />
      )}
    </GroupedList>
  )
}

export function WideSchoolsHub() {
  const { t, i18n } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const navigate = useNavigate()
  const layout = useShellLayout()
  const canSeeMoney = useCanAccess('billing')
  const { tenantName, archetype } = useTenant()
  const { date } = useHomeGreeting()
  const { schools, activeSchoolId, isTransitioning, choose } = useSchoolChoices()
  const num = (n: number) => localDigits(n, i18n.language)

  const running = useMemo(() => schools.filter((s) => s.status !== 'setup'), [schools])
  const settingUp = useMemo(() => schools.filter((s) => s.status === 'setup').sort((a, b) => a.name.localeCompare(b.name)), [schools])
  const figureIds = useMemo(() => [...running].sort((a, b) => a.name.localeCompare(b.name)).slice(0, HUB_FIGURES_MAX).map((s) => s.id), [running])
  // Every row fits on a wide screen: each listed school is read at once, through the hub's one gate.
  const seen = useMemo(() => new Set(figureIds), [figureIds])
  const pulses = useSchoolPulses(figureIds, seen, canSeeMoney)
  const settled = figureIds.length > 0 && figureIds.every((id) => pulses[id]?.settled)
  const ordered = useMemo(() => orderSchools(running, pulses, settled), [running, pulses, settled])
  const figures = useMemo(() => new Set(figureIds), [figureIds])

  const open = (id: string) => {
    if (id !== activeSchoolId) choose(id)
    void navigate({ href: OPEN_SCHOOL })
  }

  const count = t('phone.schools.wide.schoolCount', { count: running.length, n: num(running.length) })
  const districts = districtsOf(running)
  const schoolsLine = districts.complete
    ? t('phone.schools.wide.inDistricts', { count: districts.names.length, schools: count, d: num(districts.names.length) })
    : count
  const headLine = districts.complete ? t('phone.schools.wide.districtList', { line: schoolsLine, names: districts.names.join(', ') }) : schoolsLine
  const group = tenantName || t('phone.schools.wide.group')
  const rows = { schools: ordered, pulses, figures, disabled: isTransitioning, onOpen: open }

  return (
    <div data-page="schools" className="flex flex-col gap-4 p-4 lg:p-5">
      <OfflineBanner />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{[group, date].filter(Boolean).join(' · ')}</p>
          <h1 className="m-0 text-phone-title1 font-bold leading-8.5 tracking-[-0.02em] text-[rgb(var(--text-primary))]">{tNav('phoneTabs.schools')}</h1>
        </div>
        <a
          href={ADD_SCHOOL}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return
            e.preventDefault()
            void navigate({ to: ADD_SCHOOL, search: { leaId: undefined } as never })
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-phone-subhead font-semibold text-[rgb(var(--text-primary))] no-underline hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('phone.schools.addSchool')}
        </a>
      </div>

      <SchoolsBand
        label={group}
        schools={ordered}
        pulses={pulses}
        figureIds={figures}
        withMoney={canSeeMoney}
        head={
          <>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{group}</b>
            <span>
              <span aria-hidden="true">· </span>
              {headLine}
            </span>
          </>
        }
      />

      <div className="flex flex-col gap-1.5">
        {layout === 'desktop' ? <SchoolTable {...rows} /> : <SchoolCards {...rows} />}
        <p className="m-0 px-1 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{t('phone.schools.wide.footnote')}</p>
        {running.length > HUB_FIGURES_MAX && (
          <p className="m-0 px-1 text-xs leading-snug text-[rgb(var(--text-tertiary))]">{t('phone.schools.figuresFirst', { n: num(HUB_FIGURES_MAX) })}</p>
        )}
      </div>

      <GroupPanel schoolsLine={schoolsLine} settingUp={settingUp} association={associationFor(archetype)} province={sharedProvince(running)} />
    </div>
  )
}
