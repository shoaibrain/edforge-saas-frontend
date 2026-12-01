/**
 * Principal and organization-admin Today (#717 plan A2 T1, spec §11.4–§11.6).
 * The header (TodayHeader) carries the school and the date. The page opens
 * on the school's moment, then at most three things to check ("Also now"),
 * then this year so far: fees collected of billed (amounts only, D1; the same
 * read and selector as Finance's overview, labelled "This school · 2083") and
 * the students, with 30 days of attendance read only once the tile is near
 * the screen. An admin's other schools live in the Schools tab (TD-07).
 * Read-only: approvals and reminders are not built (edforge#1601).
 */
import { AlertTriangle, ClipboardCheck, GraduationCap, ShieldAlert, Wallet } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { AreaTile, GroupedList, GroupedListSkeleton, ListRow, Pressable, Ring, Sparkline, TodayCard, useConstrainedNetwork, useInView } from '@edforge/ui'
import type { Signal } from '@edforge/ui'
import { useCanAccess } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import {
  formatRate,
  useAcademicsSnapshot,
  useFinanceSummary,
  useHomeAcademicYear,
  useHomeYearLabel,
  useHomeAlerts,
  useHomeAttendanceTrend,
  useShortMoney,
  useTodayAttendanceSummary,
  type HomeAlert,
  type TodayAttendanceSummary,
} from '../../../hooks/useHomeData'
import { useAccessChecks } from '../../../hooks/useAccessSignals'
import type { AcademicYearResponse } from '../../../services/home.service'
import { ATTENDANCE_BOARD_HREF, topMoment, usualRate, type Moment } from '../../../lib/today-moments'
import { setTodayHero } from '../../../lib/today-hero'
import { TodayCardSkeleton, TodayPage } from './parts'
import { useGo, useNum } from './hooks'

const ALSO_NOW_ROWS = 3

/** The card for the school's top moment (§11.6). */
function MomentCard({ today, moment, usual, trend }: { today: TodayAttendanceSummary; moment: Moment; usual: number | null; trend: number[] }) {
  const { t, i18n } = useTranslation('dashboard')
  const go = useGo()
  const num = useNum()
  const rate = (r: number) => formatRate(r, i18n.language)

  if (today.status === 'loading') return <TodayCardSkeleton label={t('phoneToday.loading')} />
  if (today.status === 'no_school') {
    return <TodayCard icon={GraduationCap} eyebrow={t('phone.today.today')} title={t('phoneToday.noSchool')} subtitle={t('phoneToday.noSchoolSub')} />
  }
  if (today.status !== 'ready') {
    return (
      <TodayCard
        icon={GraduationCap}
        eyebrow={t('phone.today.today')}
        title={t('phoneToday.school.attendanceTitle')}
        subtitle={t('phoneToday.attendanceUnavailable')}
      />
    )
  }

  switch (moment.kind) {
    case 'attendance_open': {
      const counts = { taken: num(moment.taken), total: num(moment.total) }
      const left = moment.total - moment.taken
      return (
        <TodayCard
          icon={GraduationCap}
          eyebrow={t('phone.today.nowAttendance')}
          visual={<Ring percentage={(moment.taken / moment.total) * 100} size={88} strokeWidth={8} tone="academics" label={t('phone.today.ringLabel', counts)} />}
          title={t('phone.today.openTitle', counts)}
          subtitle={
            moment.rate == null
              ? undefined
              : usual == null
                ? t('phone.today.present', { rate: rate(moment.rate) })
                : t('phone.today.presentUsually', { rate: rate(moment.rate), usual: rate(usual) })
          }
          action={{ label: t('phone.today.seeClasses', { count: left, n: num(left) }), icon: ClipboardCheck, href: ATTENDANCE_BOARD_HREF, onPress: go(ATTENDANCE_BOARD_HREF) }}
        />
      )
    }
    case 'attendance_done':
      return (
        <TodayCard
          icon={GraduationCap}
          eyebrow={t('phone.today.today')}
          title={moment.rate == null ? t('phone.today.doneAllMarked', { n: num(moment.total) }) : t('phone.today.doneTitle', { rate: rate(moment.rate) })}
          subtitle={usual == null ? undefined : t('phone.today.usually', { usual: rate(usual) })}
          action={{ label: t('phone.today.seeBoard'), href: ATTENDANCE_BOARD_HREF, onPress: go(ATTENDANCE_BOARD_HREF) }}
        >
          {usual != null && trend.length > 1 && (
            <Sparkline values={trend} tone="academics" width={300} height={48} className="h-12 w-full" label={t('phone.today.trendLabel', { rate: rate(usual) })} />
          )}
        </TodayCard>
      )
    case 'marks_due':
      return (
        <TodayCard
          icon={GraduationCap}
          eyebrow={t('phone.today.nowExams')}
          title={t('phone.today.marksTitle', { exam: moment.exam, entered: num(moment.entered), total: num(moment.total) })}
        />
      )
    case 'quiet':
      return <TodayCard icon={GraduationCap} eyebrow={t('phone.today.today')} title={t('phone.today.quietTitle')} subtitle={t('phone.today.quietSub')} />
  }
}

/** A row's title and its description, both wrapping (TD-13: Nepali descriptions ran past the edge). */
function RowText({ title, description }: { title: string; description?: string }) {
  return (
    <>
      {title}
      {description && <span className="mt-0.5 block text-sm leading-snug text-[rgb(var(--text-secondary))]">{description}</span>}
    </>
  )
}

/** Held on its skeleton until every source has answered, then drawn once in a fixed order (L-10). */
function AlsoNow({ alerts, signals = [], ready }: { alerts: HomeAlert[]; signals?: Signal[]; ready: boolean }) {
  const { t } = useTranslation('dashboard')
  const go = useGo()
  if (!ready) return <GroupedListSkeleton header={t('phone.today.alsoNow')} label={t('phone.today.alsoNowLoading')} />
  const rows: ReactNode[] = [
    ...alerts.map((a) => (
      <ListRow
        key={a.id}
        icon={AlertTriangle}
        title={<RowText title={a.title} description={a.description} />}
        status={a.severity === 'critical' ? { tone: 'danger', label: t('phoneToday.school.urgent') } : undefined}
        href={a.href}
        onPress={go(a.href)}
      />
    )),
    ...signals.map((s) => (
      <ListRow key={s.id} icon={ShieldAlert} title={<RowText title={s.title} description={s.description} />} onPress={s.fix?.onAction} />
    )),
  ].slice(0, ALSO_NOW_ROWS)
  if (rows.length === 0) return null
  return <GroupedList header={t('phone.today.alsoNow')}>{rows}</GroupedList>
}

/** The admin's Also now adds the access checks (expired invitations, two-step sign-in). */
function AdminAlsoNow({ alerts, ready }: { alerts: HomeAlert[]; ready: boolean }) {
  const go = useGo()
  const access = useAccessChecks((href) => go(href)())
  return <AlsoNow alerts={alerts} signals={access.signals} ready={ready && access.settled} />
}

/** AreaTile's own label is 12px, under the 13px floor for Devanagari (XC-10), so the tiles carry theirs. */
function TileLabel({ children }: { children: ReactNode }) {
  return <p className="m-0 text-sm font-semibold text-[rgb(var(--text-secondary))]">{children}</p>
}

function YearTile({ href, children }: { href: string; children: ReactNode }) {
  const go = useGo()
  return (
    <li className="flex">
      <Pressable href={href} onPress={go(href)} className="flex w-full rounded-xl bg-[rgb(var(--background-secondary))] p-3.5 text-[rgb(var(--text-primary))]">
        {children}
      </Pressable>
    </li>
  )
}

/** This year so far: fees collected of billed, and the students with 30 days of attendance. */
function YearSoFar({ schoolId, year, canSeeMoney, trend, sectionRef }: {
  schoolId: string
  year: AcademicYearResponse | null | undefined
  canSeeMoney: boolean
  trend: { values: number[]; avg: number | null }
  sectionRef: RefObject<HTMLElement | null>
}) {
  const { t, i18n } = useTranslation('dashboard')
  const num = useNum()
  const money = useShortMoney()
  const constrained = useConstrainedNetwork()
  const yearLabel = useHomeYearLabel(year)
  const finance = useFinanceSummary(canSeeMoney ? schoolId : null, year?.name)
  const snapshot = useAcademicsSnapshot(schoolId, year?.yearId)
  const fees = canSeeMoney ? finance.data?.year : null
  const enrolled = snapshot.totalEnrolled
  const avg = trend.avg == null ? null : formatRate(trend.avg, i18n.language)

  return (
    <section ref={sectionRef} aria-labelledby="today-year-so-far" className="flex flex-col">
      {(fees || enrolled != null) && (
        <>
          <h2 id="today-year-so-far" className="ef-hig-section-header m-0 px-4 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
            {t('phone.today.yearSoFar')}
          </h2>
          <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 phone-landscape:grid-cols-2">
            {fees && (
              <YearTile href="/finance">
                <AreaTile area="finance" icon={Wallet}>
                  <TileLabel>{t('phone.today.feesCollected')}</TileLabel>
                  <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('homeV2.scope.thisSchoolYear', { year: yearLabel })}</p>
                  <p className="m-0 text-base font-semibold leading-snug">
                    {t('phone.today.feesOfBilled', { collected: money(fees.collected), billed: money(fees.billed) })}
                  </p>
                  {fees.overdue > 0 && (
                    <p className="m-0 text-sm text-[rgb(var(--state-warning-fg))]">{t('phone.today.overdue', { amount: money(fees.overdue) })}</p>
                  )}
                </AreaTile>
              </YearTile>
            )}
            {enrolled != null && (
              <YearTile href="/academics/students">
                <AreaTile area="academics" icon={GraduationCap}>
                  <TileLabel>{t('phone.today.students')}</TileLabel>
                  <p className="m-0 text-2xl font-bold leading-tight tabular-nums">{num(enrolled)}</p>
                  {snapshot.activeSections != null && (
                    <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
                      {t('phone.today.inClassrooms', { count: snapshot.activeSections, n: num(snapshot.activeSections) })}
                    </p>
                  )}
                  {avg != null && (
                    <div className="mt-1.5 flex items-center gap-2">
                      {!constrained && <Sparkline values={trend.values} tone="academics" width={72} height={20} label={t('phone.today.attendance30', { rate: avg })} />}
                      <span className="text-sm text-[rgb(var(--text-secondary))]">{t('phone.today.attendance30', { rate: avg })}</span>
                    </div>
                  )}
                </AreaTile>
              </YearTile>
            )}
          </ul>
        </>
      )}
    </section>
  )
}

export function SchoolToday({ schoolId, persona }: { schoolId: string; persona: 'principal' | 'admin' }) {
  const canSeeMoney = useCanAccess('billing', schoolId)
  const { data: year, isLoading: yearLoading } = useHomeAcademicYear(schoolId)
  const yearId = year?.yearId
  const today = useTodayAttendanceSummary(schoolId, yearId)
  const finance = useFinanceSummary(canSeeMoney ? schoolId : null, year?.name)
  const moment = topMoment({ attendance: today })
  const [yearRef, yearInView] = useInView<HTMLElement>()
  // The done card draws the 30-day line, so that moment reads the trend at once.
  const trend = useHomeAttendanceTrend(schoolId, yearInView || moment.kind === 'attendance_done')
  const rates = trend.chartData.map((p) => p.rate)
  const usual = usualRate(rates)
  const { alerts, isLoading: alertsLoading } = useHomeAlerts(
    schoolId,
    yearId,
    finance.data ? { overdue: finance.data.overdue, collectionRate: finance.data.collectionRate } : undefined,
    today.rate,
    trend.summary?.avg ?? null,
    today.status !== 'loading',
  )
  const alsoNowReady = !yearLoading && today.status !== 'loading' && !finance.isLoading && !alertsLoading

  return (
    <TodayPage>
      <div ref={setTodayHero}>
        <MomentCard today={today} moment={moment} usual={usual} trend={rates} />
      </div>
      {persona === 'admin' ? <AdminAlsoNow alerts={alerts} ready={alsoNowReady} /> : <AlsoNow alerts={alerts} ready={alsoNowReady} />}
      <YearSoFar
        schoolId={schoolId}
        year={year}
        canSeeMoney={canSeeMoney}
        trend={{ values: rates, avg: trend.summary?.avg ?? null }}
        sectionRef={yearRef}
      />
    </TodayPage>
  )
}
