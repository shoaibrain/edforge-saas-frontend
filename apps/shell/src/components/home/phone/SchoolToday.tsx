/**
 * Principal and organization-admin Today (#717 spec §10.2). Both open on the
 * school's morning (attendance and the classes still to mark), then the
 * school at a glance. The principal then sees what to check; the admin sees
 * their other schools (tap to switch) and the access checks. Read-only: approvals and
 * reminders are not built (edforge#1601).
 */
import { useMemo } from 'react'
import { AlertTriangle, Banknote, Clock, GraduationCap, ListChecks, Presentation, ShieldAlert } from 'lucide-react'
import { MobileCardList, MobileCardRow, StatusBadge, TodayCard } from '@edforge/ui'
import { useCanAccess } from '@edforge/abac'
import { usePaymentsSummary } from '@edforge/finance-services'
import { schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import {
  formatRate,
  useAcademicsSnapshot,
  useFinanceSummary,
  useHomeAcademicYear,
  useHomeAlerts,
  useShortMoney,
  useTodayAttendance,
} from '../../../hooks/useHomeData'
import { useAccessSignals } from '../../../hooks/useAccessSignals'
import { useSettings } from '../../../lib/shell-context'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { Monogram } from '../../layout/SchoolSwitcher'
import { GlanceGrid, GlanceTile, RowIcon, TodayCardSkeleton, TodayPage, TodaySection } from './parts'
import { useGo, useNum } from './hooks'

const NOT_MARKED_HREF = '/academics/classrooms?tab=attendance'

/** The brand card: how the school's morning is going, and the one way to act on it. */
function SchoolMorningCard({ schoolId, eyebrow, pill }: { schoolId: string; eyebrow: string; pill?: string }) {
  const { t, i18n } = useTranslation('dashboard')
  const go = useGo()
  const num = useNum()
  const { data: year } = useHomeAcademicYear(schoolId)
  const today = useTodayAttendance(schoolId, year?.yearId)

  if (today.status === 'loading') return <TodayCardSkeleton label={t('phoneToday.loading')} />
  if (today.status === 'no_school') return <TodayCard eyebrow={eyebrow} pill={pill} title={t('phoneToday.noSchool')} subtitle={t('phoneToday.noSchoolSub')} />
  if (today.status !== 'ready') return <TodayCard eyebrow={eyebrow} pill={pill} title={t('phoneToday.school.attendanceTitle')} subtitle={t('phoneToday.attendanceUnavailable')} />

  const notMarked = today.total - today.taken
  return (
    <TodayCard
      eyebrow={eyebrow}
      pill={pill}
      title={today.rate == null ? t('phoneToday.school.notMarkedYet') : t('phoneToday.school.present', { rate: formatRate(today.rate, i18n.language) })}
      subtitle={t('phoneToday.school.classesMarked', { taken: num(today.taken), total: num(today.total) })}
      action={
        notMarked > 0
          ? { label: t('phoneToday.school.seeNotMarked', { count: notMarked, n: num(notMarked) }), icon: ListChecks, href: NOT_MARKED_HREF, onPress: go(NOT_MARKED_HREF) }
          : undefined
      }
    />
  )
}

/** The school's figures; money only for people who may see billing. */
function SchoolGlance({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  const money = useShortMoney()
  const settings = useSettings()
  const canSeeMoney = useCanAccess('billing', schoolId)
  const { data: year } = useHomeAcademicYear(schoolId)
  const snapshot = useAcademicsSnapshot(schoolId, year?.yearId)
  const finance = useFinanceSummary(canSeeMoney ? schoolId : null)
  const day = schoolToday(settings.timezone)
  const collected = usePaymentsSummary(schoolId, { from: day, to: day }, { enabled: canSeeMoney })
  const dash = '—'

  return (
    <TodaySection title={t('phoneToday.school.atAGlance')}>
      <GlanceGrid>
        {canSeeMoney && (
          <GlanceTile
            icon={Banknote}
            label={t('phoneToday.school.collectedToday')}
            value={collected.data ? money(collected.data.netCollected) : dash}
            href="/finance/payments"
          />
        )}
        {canSeeMoney && (
          <GlanceTile
            icon={Clock}
            attention={(finance.data?.outstanding ?? 0) > 0}
            label={t('phoneToday.school.owedNow')}
            value={finance.data ? money(finance.data.outstanding) : dash}
            href="/finance/accounts?chip=owes"
          />
        )}
        <GlanceTile
          icon={GraduationCap}
          label={t('phoneToday.school.enrolled')}
          value={snapshot.totalEnrolled == null ? dash : num(snapshot.totalEnrolled)}
          href="/academics/students"
        />
        <GlanceTile
          icon={Presentation}
          label={t('phoneToday.school.classrooms')}
          value={snapshot.activeSections == null ? dash : num(snapshot.activeSections)}
          href="/academics/classrooms"
        />
      </GlanceGrid>
    </TodaySection>
  )
}

export function PrincipalToday({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const go = useGo()
  const canSeeMoney = useCanAccess('billing', schoolId)
  const { data: year } = useHomeAcademicYear(schoolId)
  const yearId = year?.yearId
  const today = useTodayAttendance(schoolId, yearId)
  const finance = useFinanceSummary(canSeeMoney ? schoolId : null)
  const { alerts } = useHomeAlerts(
    schoolId,
    yearId,
    finance.data ? { overdue: finance.data.overdue, collectionRate: finance.data.collectionRate } : undefined,
    today.rate,
    null,
    today.status !== 'loading',
  )

  return (
    <TodayPage>
      <SchoolMorningCard schoolId={schoolId} eyebrow={t('phoneToday.school.thisMorning')} />
      <SchoolGlance schoolId={schoolId} />
      {alerts.length > 0 && (
        <TodaySection title={t('phoneToday.school.toCheck')}>
          <MobileCardList
            aria-label={t('phoneToday.school.toCheck')}
            items={alerts}
            getKey={(a) => a.id}
            state="ready"
            empty={{ title: t('phoneToday.school.toCheck') }}
            renderRow={(a) => (
              <MobileCardRow
                leading={<RowIcon icon={AlertTriangle} />}
                title={a.title}
                meta={a.description}
                trailing={a.severity === 'critical' ? <StatusBadge tone="danger" size="sm">{t('phoneToday.school.urgent')}</StatusBadge> : undefined}
                href={a.href}
                onPress={go(a.href)}
              />
            )}
          />
        </TodaySection>
      )}
    </TodayPage>
  )
}

export function AdminToday({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const go = useGo()
  const num = useNum()
  const { schools, activeSchool, activeSchoolId, isTransitioning, choose } = useSchoolChoices()
  const signals = useAccessSignals((href) => go(href)())
  const others = useMemo(() => schools.filter((s) => s.id !== activeSchoolId), [schools, activeSchoolId])

  return (
    <TodayPage>
      <SchoolMorningCard
        schoolId={schoolId}
        eyebrow={activeSchool ? t('phoneToday.admin.schoolThisMorning', { school: activeSchool.name }) : t('phoneToday.school.thisMorning')}
        pill={schools.length > 1 ? t('phoneToday.admin.schools', { count: schools.length, n: num(schools.length) }) : undefined}
      />
      <SchoolGlance schoolId={schoolId} />
      {others.length > 0 && (
        <TodaySection title={t('phoneToday.admin.otherSchools')}>
          <MobileCardList
            aria-label={t('phoneToday.admin.otherSchools')}
            items={others}
            getKey={(s) => s.id}
            state="ready"
            empty={{ title: t('phoneToday.admin.otherSchools') }}
            footer={t('phoneToday.admin.switchHint')}
            renderRow={(s) => (
              <MobileCardRow
                leading={<Monogram name={s.name} className="h-10 w-10 rounded-full" />}
                title={s.name}
                meta={s.code}
                trailing={s.status === 'setup' ? <StatusBadge tone="info" size="sm">{tNav('schoolSwitcher.settingUp')}</StatusBadge> : undefined}
                onPress={isTransitioning ? undefined : () => choose(s.id)}
              />
            )}
          />
        </TodaySection>
      )}
      {signals.length > 0 && (
        <TodaySection title={t('phoneToday.school.toCheck')}>
          <MobileCardList
            aria-label={t('phoneToday.school.toCheck')}
            items={signals}
            getKey={(s) => s.id}
            state="ready"
            empty={{ title: t('phoneToday.school.toCheck') }}
            renderRow={(s) => (
              <MobileCardRow
                leading={<RowIcon icon={ShieldAlert} />}
                title={s.title}
                meta={s.description}
                onPress={s.fix?.onAction}
              />
            )}
          />
        </TodaySection>
      )}
    </TodayPage>
  )
}
