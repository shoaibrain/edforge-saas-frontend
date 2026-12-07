/**
 * AdminCommandCenter — dashboard recipe
 *
 * Home page for school administrators, on the canonical dashboard surfaces:
 * ⑧ AttentionCorner → StatBand (KPIs) → WidgetCard grid (⑤). The greeting lives
 * in the shell topbar (HomeTopbarCenter). All live data hooks + operational chrome
 * (offline banner, getting-started, day-change, per-widget loading/error/retry,
 * section error boundaries, reduced-motion stagger) are preserved.
 */

import { lazy, Suspense, useEffect } from 'react'
import { motion } from 'framer-motion'
import { WifiOff } from 'lucide-react'
import {
  StatBand,
  type StatMetric,
  type StatBandState,
  AttentionCorner,
  AttentionCornerPill,
  AttentionCornerShade,
  useSignalAcks,
  type Signal,
  WidgetGrid,
  WidgetCard,
  useInView,
  useOnlineStatus,
} from '@edforge/ui'
import { useAccessSignals } from '../../hooks/useAccessSignals'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { isRefusal } from '@edforge/api-client/errors'
import { ATTENDANCE_TARGET } from '@edforge/config/attendance'
import { useStudentAccountSummary } from '@edforge/finance-services'
import { academicYearLabel, localDigits } from '@edforge/date-utils'
import { useSettings, useShell } from '../../lib/shell-context'
import { useGettingStarted } from '../../hooks/useGettingStarted'
import { GettingStartedGuide } from './GettingStartedGuide'
import { AttendanceTrendFooter } from './AttendanceTrendFooter'
import { FinanceSummaryCard, FinanceSummaryFooter } from './FinanceSummaryCard'
import { AttendanceBySectionCard } from './AttendanceBySectionCard'
import { RecentActivityFeed } from './RecentActivityFeed'
import { SectionErrorBoundary } from './SectionErrorBoundary'
import {
  useHomeAcademicYear,
  useAcademicsSnapshot,
  useHomeAlerts,
  useHomeAttendanceTrend,
  useFinanceSummary,
  useSectionAttendanceItems,
  useTodayAttendance,
  useRecentActivityItems,
  useDayChangeDetection,
  formatRate,
  useShortMoney,
  type HomeAlert,
} from '../../hooks/useHomeData'
import { useHomeStore } from '../../stores/home.store'

// Recharts (~100 KB gzip) loads with the trend card, not with Home (#711 PR-6).
const AttendanceTrendCard = lazy(() => import('./AttendanceTrendCard').then((m) => ({ default: m.AttendanceTrendCard })))
const chartSkeleton = <div className="h-48 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" aria-hidden="true" />

// ============================================================================
// ANIMATION VARIANTS (Ticket 4.7: prefers-reduced-motion support)
// ============================================================================

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const sectionVariants = prefersReducedMotion
  ? undefined
  : { hidden: { opacity: 0 }, visible: { opacity: 1 } }

const staggerContainer = prefersReducedMotion
  ? undefined
  : { visible: { transition: { staggerChildren: 0.06 } } }

// ============================================================================
// COMPONENT
// ============================================================================

interface AdminCommandCenterProps {
  schoolId: string | null
}

export function AdminCommandCenter({ schoolId }: AdminCommandCenterProps) {
  const { t, i18n } = useTranslation('dashboard')
  const language = i18n.language
  const count = (n: number) => localDigits(n.toLocaleString('en-US'), language)
  const navigate = useNavigate()
  const settings = useSettings()
  const { availableSchools } = useShell()
  const formatShort = useShortMoney()
  const setActiveAcademicYear = useHomeStore((s) => s.setActiveAcademicYear)
  const gettingStarted = useGettingStarted()

  // ── Ticket 4.2: Online status ─────────────────────────────────────────
  const isOnline = useOnlineStatus()

  // ── Ticket 4.4: Day-change detection ───────────────────────────────────
  useDayChangeDetection()

  // ── Data fetching (parallel) ────────────────────────────────────────────
  const { data: academicYear, error: yearError } = useHomeAcademicYear(schoolId)
  const academicYearId = academicYear?.yearId
  const noYear = academicYear === null
  // A role the server refuses school-year reads has no academic figures at all.
  const yearRefused = isRefusal(yearError)

  const snapshot = useAcademicsSnapshot(schoolId, academicYearId)
  const today = useTodayAttendance(schoolId, academicYearId)
  // Finance is staff-only: a role without billing:view neither sees nor fetches it.
  const canViewBilling = usePermission('view', 'billing', schoolId ?? undefined)
  // The KPI band loads first; what only widgets and alerts need waits for it (#711 PR-6 bandwidth budget).
  // Settled once the year is known (or refused) and the snapshot has answered — its reads stay
  // disabled with no year, so this never waits forever.
  const kpiSettled = (academicYear !== undefined || !!yearError) && !snapshot.isLoading
  const { data: financeSummary, isLoading: financeLoading, isError: financeError, refetch: financeRefetch } =
    useFinanceSummary(canViewBilling && kpiSettled ? schoolId : null, academicYear?.name)
  const financePending = canViewBilling && (!kpiSettled || financeLoading)
  // How many accounts owe, of how many (as Finance's overview says it); the owed figure is the owed model's.
  const owed = useStudentAccountSummary(canViewBilling && schoolId ? schoolId : '')
  const canViewAttendance = usePermission('view', 'attendance', schoolId ?? undefined)
  // The trend chart and its data load when the card scrolls into view.
  const [trendRef, trendSeen] = useInView<HTMLDivElement>()
  const trend = useHomeAttendanceTrend(schoolId, !!schoolId && canViewAttendance && trendSeen)
  const showTrend = canViewAttendance && !trend.isRefused
  const showClassroomAttendance = canViewAttendance && !yearRefused && today.status !== 'refused'

  // Alerts (deferred until snapshot + finance load)
  const coreLoaded = !snapshot.isLoading
  const { alerts, isLoading: alertsLoading } = useHomeAlerts(
    schoolId,
    academicYearId,
    financeSummary
      ? { overdue: financeSummary.overdue, collectionRate: financeSummary.collectionRate }
      : undefined,
    today.rate,
    trend.summary?.avg ?? null,
    coreLoaded,
  )

  // Bottom row data
  const sectionAttendance = useSectionAttendanceItems(schoolId, academicYearId)
  const activityFeed = useRecentActivityItems(financeSummary, financePending)

  // ── Sync to store for Header ────────────────────────────────────────────
  useEffect(() => {
    setActiveAcademicYear(academicYear ?? null)
  }, [academicYear, setActiveAcademicYear])

  // ── KPI band (calm by default; attention only via state) ────────────────
  const rate = today.rate
  const attendanceState: StatBandState =
    rate == null ? 'normal' : rate >= ATTENDANCE_TARGET ? 'good' : 'warn'
  const yearLabel = localDigits(academicYearLabel(academicYear, settings?.calendarSystem), language)
  const failed = t('homeV2.kpi.loadFailed')
  const noYearSub = t('homeV2.kpi.noYear')
  const notForRole = t('homeV2.kpi.notForRole')

  const attendanceBase = { label: t('homeV2.kpi.todaysAttendance'), shortLabel: t('homeV2.kpi.todaysAttendanceShort'), iconSignature: 'metric_attendance', state: 'normal' } as const
  // Before any classroom marks a roll, "0%" reads as everyone absent; say it plainly instead.
  const notMarkedYet = today.status === 'ready' && today.total > 0 && today.taken === 0
  const attendanceMetric: StatMetric = yearRefused || today.status === 'refused'
    ? { ...attendanceBase, value: '—', sub: notForRole }
    : noYear
    ? { ...attendanceBase, value: '—', sub: noYearSub }
    : today.status === 'no_school'
      ? { ...attendanceBase, value: t('homeV2.kpi.noSchool'), sub: t('homeV2.kpi.noSchoolCaption') }
      : notMarkedYet
        ? { ...attendanceBase, value: t('homeV2.kpi.notMarkedYet'), sub: t('homeV2.kpi.notMarkedSub', { count: today.total, total: count(today.total) }) }
      : rate != null
        ? {
            ...attendanceBase,
            value: `${formatRate(rate, language)}%`,
            state: attendanceState,
            meter: { pct: rate, target: ATTENDANCE_TARGET },
            sub: today.total > 0 ? t('homeV2.kpi.takenIn', { count: today.total, taken: count(today.taken), total: count(today.total) }) : undefined,
          }
        : today.status === 'ready' && today.total > 0
          ? { ...attendanceBase, value: t('homeV2.kpi.takenOf', { taken: count(today.taken), total: count(today.total) }), sub: t('homeV2.kpi.takenSoFar') }
          : {
              ...attendanceBase,
              value: '—',
              sub: today.status === 'failed' ? failed : today.status === 'ready' ? t('homeV2.kpi.noClassroomsToday') : undefined,
            }

  // Owed now is the owed model (L-1, `owedSummary`): this year's open invoices, the figure Finance's
  // overview, Student accounts and Invoices show and the financial overview card below repeats.
  // Previous dues stay apart; the accounts summary only says how many accounts owe.
  const owedModel = financeSummary?.owed ?? null
  const owedFig = owedModel?.ok ? owedModel : null
  const late = owedFig?.late.amount ?? 0
  const owedAccounts = owed.data && !owed.data.truncated ? owed.data : null
  const owedMetric: StatMetric = {
    label: t('homeV2.kpi.owedNow'),
    shortLabel: t('homeV2.kpi.owedNowShort'),
    value: owedFig ? formatShort(owedFig.owed) : '—',
    ...(owedFig && { figure: { name: 'owed' as const, value: owedFig.owed } }),
    iconSignature: 'fees',
    state: 'normal',
    // A late amount is a status line under the figure — never a pill over it.
    ...(late > 0 ? { subTone: 'danger' as const } : {}),
    sub: late > 0
      ? t('homeV2.kpi.overdueLine', { amount: formatShort(late), year: yearLabel })
      : owedModel && !owedModel.ok
        ? t(`homeV2.kpi.owedUnknown.${owedModel.reason}`)
        : owedFig && owedAccounts
          ? t('homeV2.kpi.owedOn', { count: owedAccounts.accountsWithBalance, accounts: count(owedAccounts.accountsWithBalance), total: count(owedAccounts.totalAccounts) })
          : financeError
            ? failed
            : yearRefused
              ? notForRole
              : noYear
                ? noYearSub
                : undefined,
  }

  const metrics: StatMetric[] = [
    {
      label: t('homeV2.kpi.enrolledThisYear'),
      shortLabel: t('homeV2.kpi.enrolledThisYearShort'),
      value: snapshot.totalEnrolled != null ? count(snapshot.totalEnrolled) : '—',
      ...(snapshot.totalEnrolled != null && { figure: { name: 'students' as const, value: snapshot.totalEnrolled } }),
      iconSignature: 'students',
      state: 'normal',
      primary: true,
      sub: yearRefused || snapshot.enrolledRefused ? notForRole : noYear ? noYearSub : snapshot.enrolledFailed ? failed : yearLabel ? t('homeV2.kpi.enrolledCaption', { year: yearLabel }) : undefined,
    },
    {
      label: t('homeV2.kpi.activeClassrooms'),
      shortLabel: t('homeV2.kpi.activeClassroomsShort'),
      value: snapshot.activeSections != null ? count(snapshot.activeSections) : '—',
      ...(snapshot.activeSections != null && { figure: { name: 'classrooms' as const, value: snapshot.activeSections } }),
      iconSignature: 'sections',
      state: 'normal',
      sub: yearRefused || snapshot.sectionsRefused ? notForRole : noYear ? noYearSub : snapshot.sectionsFailed ? failed : academicYear ? t('homeV2.kpi.activeClassroomsCaption') : undefined,
    },
    attendanceMetric,
    ...(canViewBilling ? [owedMetric] : []),
  ]

  // ── ⑧ Attention Corner signals (replaces the AlertLane stack). Home has no
  // page header row (the greeting lives in the shell topbar), so the corner
  // mounts as its own slim row: pill left, shade in flow below. Signals map
  // straight from useHomeAlerts and auto-resolve when the data heals.
  const { acked, ack, unack } = useSignalAcks()
  const accessSignals = useAccessSignals((href) => void navigate({ href }))
  const homeSignals: Signal[] = alerts.filter((a: HomeAlert) => canViewBilling || a.module !== 'finance').map((a: HomeAlert) => ({
    id: a.id,
    severity: a.severity === 'critical' ? 'critical' : 'warn',
    domain:
      a.module === 'finance'
        ? t('homeV2.headerZone.domains.finance')
        : t('homeV2.headerZone.domains.attendance'),
    title: a.title,
    description: a.description,
    fix: {
      label: a.module === 'finance' ? t('homeV2.alerts.reviewBilling') : t('homeV2.alerts.viewStudents'),
      onAction: () => void navigate({ href: a.href }),
    },
  }))
  const signals: Signal[] = [...homeSignals, ...accessSignals]

  // ── Guard ───────────────────────────────────────────────────────────────
  if (!schoolId) {
    // Fresh tenant with no schools — show the getting-started guide
    if (availableSchools.length === 0 && gettingStarted.show) {
      return (
        <motion.div
          className="flex flex-col gap-4 px-7 py-5 phone:px-4 phone:py-3 min-h-full bg-[rgb(var(--background-primary))]"
          variants={staggerContainer}
          initial={prefersReducedMotion ? undefined : 'hidden'}
          animate="visible"
        >
          <motion.div variants={sectionVariants} transition={{ duration: 0.2 }}>
            <GettingStartedGuide
              items={gettingStarted.items}
              completedCount={gettingStarted.completedCount}
              totalCount={gettingStarted.totalCount}
              onDismiss={gettingStarted.dismiss}
            />
          </motion.div>
        </motion.div>
      )
    }
    return (
      <div className="py-16 text-center">
        <p className="text-sm text-[rgb(var(--text-tertiary))]">
          {t('homeV2.selectSchool')}
        </p>
      </div>
    )
  }

  return (
    <motion.div
      className="flex flex-col gap-4 px-7 py-5 phone:px-4 phone:py-3 min-h-full bg-[rgb(var(--background-primary))]"
      variants={staggerContainer}
      initial={prefersReducedMotion ? undefined : 'hidden'}
      animate="visible"
    >
      {/* Ticket 4.2: Offline banner */}
      {!isOnline && (
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs bg-[rgb(var(--state-warning-bg))] border border-[rgb(var(--state-warning-border))] text-[rgb(var(--state-warning-fg))]"
          role="status"
          aria-live="polite"
        >
          <WifiOff className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{t('homeV2.offline')}</span>
        </div>
      )}

      {/* SECTION 0: Getting Started Guide (for new tenants) */}
      {gettingStarted.show && (
        <motion.div variants={sectionVariants} transition={{ duration: 0.2 }}>
          <GettingStartedGuide
            items={gettingStarted.items}
            completedCount={gettingStarted.completedCount}
            totalCount={gettingStarted.totalCount}
            onDismiss={gettingStarted.dismiss}
          />
        </motion.div>
      )}

      {/* SECTION 1: ⑧ Attention Corner (severity-segmented pill → in-flow shade) */}
      <SectionErrorBoundary fallbackMessage={t('homeV2.alerts.unableToLoad')}>
        {!alertsLoading && (
          <motion.div variants={sectionVariants} transition={{ duration: 0.2 }}>
            <AttentionCorner
              signals={signals}
              acked={acked}
              onAck={ack}
              onUnack={unack}
              labels={{
                needAttention: t('homeV2.headerZone.needAttention'),
                allClear: t('homeV2.headerZone.allClear'),
                region: t('homeV2.alerts.region'),
                minimize: t('homeV2.headerZone.minimize'),
                acknowledge: t('homeV2.headerZone.acknowledge'),
                acknowledged: t('homeV2.headerZone.acknowledged'),
                acknowledgedHint: t('homeV2.headerZone.acknowledgedHint'),
                dismiss: t('homeV2.headerZone.dismiss'),
                emptyTitle: t('homeV2.headerZone.emptyTitle'),
              }}
            >
              <div className="flex items-center">
                <AttentionCornerPill data-testid="attention-pill" byDomain formatCount={count} />
              </div>
              <AttentionCornerShade className="pt-3" />
            </AttentionCorner>
          </motion.div>
        )}
      </SectionErrorBoundary>

      {/* SECTION 2: StatBand — school snapshot KPIs */}
      <SectionErrorBoundary fallbackMessage={t('homeV2.errors.unableToLoadKpi')}>
        <motion.div variants={sectionVariants} transition={{ duration: 0.2 }}>
          <StatBand metrics={metrics} ariaLabel={t('homeV2.kpi.region')} />
        </motion.div>
      </SectionErrorBoundary>

      {/* SECTION 3: ⑤ WidgetCard grid — insights + details */}
      <SectionErrorBoundary fallbackMessage={t('homeV2.errors.unableToLoadInsights')}>
        <motion.div variants={sectionVariants} transition={{ duration: 0.2 }}>
          <WidgetGrid>
            {showTrend && (
              <WidgetCard
                title={t('homeV2.trend.attendanceTrend')}
                iconSignature="attendance"
                subtitle={t('homeV2.trend.rollingAverage')}
                span={canViewBilling ? 8 : 12}
                footer={<AttendanceTrendFooter />}
              >
                <div ref={trendRef}>
                  {trendSeen ? (
                    <Suspense fallback={chartSkeleton}>
                      <AttendanceTrendCard chartData={trend.chartData} summary={trend.summary} isLoading={trend.isLoading} bare />
                    </Suspense>
                  ) : (
                    chartSkeleton
                  )}
                </div>
              </WidgetCard>
            )}

            {/* The figures are this school year's; with no current year there are none to show (no zeros). */}
            {canViewBilling && !noYear && (
              <WidgetCard
                title={t('homeV2.finance.financialOverview')}
                iconSignature="fees"
                span={showTrend ? 4 : 6}
                metric={academicYear ? t('homeV2.scope.thisSchoolYear', { year: yearLabel }) : undefined}
                footer={<FinanceSummaryFooter />}
              >
                <FinanceSummaryCard
                  owed={owedModel}
                  byFeeType={financeSummary?.byFeeType}
                  isLoading={financePending}
                  isError={financeError}
                  onRetry={() => financeRefetch()}
                  bare
                />
              </WidgetCard>
            )}

            {showClassroomAttendance && (
              <WidgetCard
                title={t('homeV2.attendance.classroomAttendance')}
                iconSignature="sections"
                span={canViewBilling ? 8 : 12}
                metric={rate != null ? t('homeV2.attendance.todayRate', { rate: formatRate(rate, language) }) : undefined}
              >
                <AttendanceBySectionCard
                  sections={sectionAttendance.sections}
                  todayRate={rate}
                  isLoading={sectionAttendance.isLoading}
                  academicYearId={academicYearId}
                  bare
                />
              </WidgetCard>
            )}

            {canViewBilling && (
              <WidgetCard
                title={t('homeV2.activity.recentActivity')}
                iconSignature="overview"
                span={showClassroomAttendance ? 4 : 6}
                link={{ label: t('homeV2.activity.viewAll'), href: '/finance/payments' }}
              >
                <RecentActivityFeed items={activityFeed.items} isLoading={activityFeed.isLoading} bare />
              </WidgetCard>
            )}
          </WidgetGrid>
        </motion.div>
      </SectionErrorBoundary>
    </motion.div>
  )
}
