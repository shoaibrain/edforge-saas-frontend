/**
 * Settings layout and home (/settings).
 *
 * Home: organization admins get a pulse band (people, schools, what to check);
 * everyone gets link rows for the pages they can open, grouped You, This
 * school and Organization (D2). Anyone else whose two-step sign-in is off
 * gets one strip about it.
 */

import { Link, Outlet, useLocation } from '@tanstack/react-router'
import {
  Activity,
  CircleUser,
  CreditCard,
  Globe,
  KeyRound,
  Network,
  Paintbrush,
  ReceiptText,
  School,
  ShieldUser,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { usePermission } from '@edforge/abac'
import { LANGUAGE_LABELS, normalizePlatformLanguage, useTranslation } from '@edforge/i18n'
import { InlineAlert, PulseBand, PulseSection } from '@edforge/ui'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useThemeStore } from '../stores/theme.store'
import { useShell, useSettings } from '../lib/shell-context'
import { useAccountCensus } from '../hooks/useUsers'
import type { AccountCensus } from '../lib/users-access'
import { isTotpOn, useMfaPreference } from '../hooks/useMfa'
import { rolesAt, isPortalRole } from '../lib/shell-people'
import { cn } from '../lib/utils'
import { SettingsCard, SettingsFrame, SettingsLinkRow } from '../components/settings/SettingsShared'

/** `GET /schools` returns at most this many, with no cursor (BA15): a full page may not be all of them. */
export { SCHOOL_PAGE_SIZE } from '@/lib/settings/school-count'
import { SCHOOL_PAGE_SIZE } from '@/lib/settings/school-count'

export default function SettingsPage() {
  const location = useLocation()
  if (location.pathname === '/settings') return <SettingsHome />
  return <Outlet />
}

type Part = { value: number; className: string }

/** A share bar with its parts named for screen readers. */
function ShareBar({ parts, label }: { parts: Part[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  return (
    <span role="img" aria-label={label} className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
      {total > 0 &&
        parts
          .filter((p) => p.value > 0)
          .map((p, i) => <span key={i} className={cn('block h-full grow basis-0', p.className)} style={{ flexGrow: p.value }} />)}
    </span>
  )
}

function CheckFlag({ to, search, tone, children }: { to: string; search?: Record<string, string>; tone: 'gold' | 'red'; children: ReactNode }) {
  return (
    <Link
      to={to}
      search={search}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold no-underline hover:shadow-[inset_0_0_0_1px_currentColor]',
        tone === 'gold'
          ? 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]'
          : 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
      )}
    >
      {children}
    </Link>
  )
}

function GoLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-sm font-semibold text-[rgb(var(--crayon-teal-ink))]">
      {children}
    </Link>
  )
}

function OrganizationPulse({ twoStepOff, census }: { twoStepOff: boolean; census: AccountCensus }) {
  const { t, i18n } = useTranslation('settings')
  const { tenantName, availableSchools, schoolsLoadFailed } = useShell()
  const settings = useSettings()

  const today = formatSchoolDate(schoolToday(settings.timezone), 'weekday', {
    calendar: settings.calendarSystem,
    language: i18n.language,
  })
  const schoolsCounted = !schoolsLoadFailed && availableSchools.length < SCHOOL_PAGE_SIZE
  const notCounted = <span aria-label={t('home.pulse.notCounted')}>—</span>
  const active = availableSchools.filter((s) => s.status === 'active').length
  const setup = availableSchools.filter((s) => s.status === 'setup').length
  const counts = census.kind === 'counted' ? census.counts : null

  return (
    <PulseBand
      label={t('home.pulse.label')}
      head={
        <>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{tenantName}</b>
          <span>· {today}</span>
          <span className="flex-1" />
          <Link
            to="/settings/access"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[rgb(var(--action-primary-bg))] py-0 pl-1.5 pr-3.5 text-sm font-semibold text-[rgb(var(--action-primary-fg))] no-underline hover:bg-[rgb(var(--action-primary-bg-hover))]"
          >
            <span className="grid h-7.5 w-7.5 place-items-center rounded-lg bg-[rgb(var(--action-primary-fg)/0.2)]">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </span>
            {t('home.pulse.invite')}
          </Link>
        </>
      }
    >
      <PulseSection
        tone="teal"
        label={t('home.pulse.people.label')}
        value={counts ? counts.people : notCounted}
        unit={
          counts
            ? schoolsCounted
              ? t('home.pulse.people.unit', { count: availableSchools.length })
              : undefined
            : t(`home.pulse.people.${census.kind}`)
        }
        caption={
          counts
            ? t('home.pulse.people.caption', { active: counts.active, invited: counts.invited, expired: counts.expired, disabled: counts.disabled })
            : undefined
        }
        action={<GoLink to="/settings/access">{t('home.pulse.people.link')}</GoLink>}
      >
        {counts && (
          <ShareBar
            label={t('home.pulse.people.bar', { active: counts.active, invited: counts.invited, expired: counts.expired, disabled: counts.disabled })}
            parts={[
              { value: counts.active, className: 'bg-[rgb(var(--crayon-teal))]' },
              { value: counts.invited, className: 'bg-[rgb(var(--crayon-blue))]' },
              { value: counts.expired, className: 'bg-[rgb(var(--crayon-gold))]' },
              { value: counts.disabled, className: 'bg-[rgb(var(--border-primary))]' },
            ]}
          />
        )}
      </PulseSection>
      <PulseSection
        tone="teal"
        label={t('home.pulse.schools.label')}
        value={schoolsCounted ? availableSchools.length : notCounted}
        unit={
          schoolsCounted
            ? t('home.pulse.schools.unit', { count: availableSchools.length })
            : t(schoolsLoadFailed ? 'home.pulse.schools.unavailable' : 'home.pulse.schools.capped')
        }
        caption={schoolsCounted ? t('home.pulse.schools.caption', { active, setup }) : undefined}
        action={<GoLink to="/settings/organization">{t('home.pulse.schools.link')}</GoLink>}
      >
        {schoolsCounted && (
          <ShareBar
            label={t('home.pulse.schools.bar', { active, setup })}
            parts={[
              { value: active, className: 'bg-[rgb(var(--crayon-teal))]' },
              { value: setup, className: 'bg-[rgb(var(--crayon-blue))]' },
            ]}
          />
        )}
      </PulseSection>
      <PulseSection
        tone="orange"
        label={t('home.pulse.check.label')}
        caption={counts?.expired || twoStepOff ? t('home.pulse.check.caption') : t('home.pulse.check.none')}
      >
        {(!!counts?.expired || twoStepOff) && (
          <span className="flex flex-wrap gap-2">
            {!!counts?.expired && (
              <CheckFlag to="/settings/access" search={{ account: 'expired' }} tone="gold">
                <b className="text-base font-bold tabular-nums">{counts.expired}</b>
                {t('home.pulse.check.expired', { count: counts.expired })}
              </CheckFlag>
            )}
            {twoStepOff && (
              <CheckFlag to="/settings/security" tone="red">
                {t('home.pulse.check.twoStepOff')}
              </CheckFlag>
            )}
          </span>
        )}
      </PulseSection>
    </PulseBand>
  )
}

function SettingsHome() {
  const { t, i18n } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? undefined
  const theme = useThemeStore((s) => s.theme)
  const { activeSchool, availableSchools, workspaceSettings } = useShell()
  const mfa = useMfaPreference()
  const census = useAccountCensus(user?.globalRole === 'TenantAdmin')

  const isAdmin = user?.globalRole === 'TenantAdmin'
  const canViewSchool = usePermission('view', 'settings:school', schoolId)
  const canViewBranding = usePermission('view', 'branding', schoolId)
  const canViewBilling = usePermission('view', 'billing', schoolId)
  const canManageGateways = usePermission('manage', 'billing', schoolId)
  const isPrincipal = !!schoolId && !!user && rolesAt(user, schoolId).includes('Principal')

  // Only a known "off" counts: an unread Cognito state shows nothing.
  const twoStepOff = mfa.isSuccess && !isTotpOn(mfa.data)
  const language = LANGUAGE_LABELS[normalizePlatformLanguage(i18n.language)]
  const schoolLinks = canViewSchool || canViewBranding || canViewBilling || (isPrincipal && !isAdmin)
  const yourSchools = user && !isAdmin ? Object.keys(user.assignments ?? {}) : []
  const schoolName = (id: string) => availableSchools.find((s) => s.id === id)?.name

  return (
    <SettingsFrame title={t('title')}>
      {isAdmin && <OrganizationPulse twoStepOff={twoStepOff} census={census} />}
      {!isAdmin && twoStepOff && (
        <InlineAlert variant="warning" title={t('home.twoStep.title')}>
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t('home.twoStep.body')}
            <Link to="/settings/security" className="font-semibold text-[rgb(var(--crayon-teal-ink))]">
              {t('home.twoStep.action')}
            </Link>
          </span>
        </InlineAlert>
      )}

      <div className="grid grid-cols-1 items-start gap-4.5 lg:grid-cols-2">
        <div className="flex flex-col gap-4.5">
          <SettingsCard title={t('home.you.title')} description={t('home.you.sub')} bodyClassName="p-0 pt-3.5 gap-0">
            <SettingsLinkRow to="/settings/account" icon={CircleUser} title={t('home.you.profile')} description={t('home.you.profileSub')} />
            <SettingsLinkRow
              to="/settings/preferences"
              icon={SlidersHorizontal}
              title={t('home.you.preferences')}
              description={t('home.you.preferencesSub')}
              extra={`${language} · ${t(`home.theme.${theme}`)}`}
            />
            <SettingsLinkRow to="/settings/security" icon={KeyRound} title={t('home.you.security')} description={t('home.you.securitySub')} />
          </SettingsCard>

          {schoolLinks && activeSchool && (
            <SettingsCard title={activeSchool.name} description={t('home.school.sub')} bodyClassName="p-0 pt-3.5 gap-0">
              {canViewSchool && (
                <SettingsLinkRow to="/settings/organization/schools" icon={School} title={t('home.school.profile')} description={t('home.school.profileSub')} />
              )}
              {canViewBranding && (
                <SettingsLinkRow to="/settings/branding" icon={Paintbrush} title={t('home.school.branding')} description={t('home.school.brandingSub')} />
              )}
              {isPrincipal && !isAdmin && (
                <SettingsLinkRow to="/settings/audit" icon={Activity} title={t('home.school.activity')} description={t('home.school.activitySub')} />
              )}
              {canViewBilling && (
                <SettingsLinkRow
                  to="/finance/configuration/fee-structures"
                  icon={ReceiptText}
                  title={t('home.school.fees')}
                  description={t('home.school.feesSub')}
                  extra={t('home.school.opensInFinance')}
                />
              )}
              {canManageGateways && (
                <SettingsLinkRow
                  to="/finance/configuration/payment-gateways"
                  icon={CreditCard}
                  title={t('home.school.gateways')}
                  description={t('home.school.gatewaysSub')}
                  extra={t('home.school.opensInFinance')}
                />
              )}
            </SettingsCard>
          )}

          {!schoolLinks && yourSchools.length > 0 && user && (
            <SettingsCard title={t('home.yourSchools.title')} description={t('home.yourSchools.sub')}>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
                {yourSchools.map((id) => (
                  <li key={id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <b className="font-semibold">{schoolName(id) ?? t('home.yourSchools.unknown')}</b>
                    <span className="text-[rgb(var(--text-secondary))]">
                      {rolesAt(user, id)
                        .sort((a, b) => Number(isPortalRole(a)) - Number(isPortalRole(b)))
                        .map((role) => t(`usersAccess.schoolRole.${role}`))
                        .join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            </SettingsCard>
          )}
        </div>

        {isAdmin && (
          <SettingsCard title={t('home.org.title')} description={t('home.org.sub')} bodyClassName="p-0 pt-3.5 gap-0">
            <SettingsLinkRow
              to="/settings/workspace"
              icon={Globe}
              title={t('home.org.workspace')}
              description={t('home.org.workspaceSub')}
              extra={workspaceSettings?.defaultCurrency}
            />
            <SettingsLinkRow to="/settings/organization" icon={Network} title={t('home.org.organization')} description={t('home.org.organizationSub')} />
            <SettingsLinkRow
              to="/settings/access"
              icon={UserCheck}
              title={t('home.org.access')}
              description={t('home.org.accessSub')}
              extra={census.kind === 'counted' ? t('home.org.people', { count: census.counts.people }) : undefined}
            />
            <SettingsLinkRow to="/settings/security-policies" icon={ShieldUser} title={t('home.org.roles')} description={t('home.org.rolesSub')} />
            <SettingsLinkRow to="/settings/audit" icon={Activity} title={t('home.org.activity')} description={t('home.org.activitySub')} />
          </SettingsCard>
        )}
      </div>

      <p className="m-0 text-sm text-[rgb(var(--text-tertiary))]">
        {t('home.privacy')}{' '}
        <a href="/privacy" className="text-[rgb(var(--crayon-teal-ink))]">
          {t('home.privacyLink')}
        </a>
      </p>
    </SettingsFrame>
  )
}
