/**
 * Roles & permissions (/settings/organization/roles): what each school role can do by
 * default, one coloured card per role. The server is the source: each role's
 * defaults (`GET /roles/defaults`) read against the permission catalog. It only
 * explains roles; who holds one is chosen in Users & access.
 *
 * "Held by N" counts the unfiltered `GET /users` list, which answers only an
 * organization admin and is counted only when read to its end within the page
 * cap; otherwise it reads "—".
 */

import { useMemo } from 'react'
import { Link, Navigate } from '@tanstack/react-router'
import { usePermissionCheck } from '@edforge/abac'
import { Trans, useTranslation } from '@edforge/i18n'
import { isRefusal } from '@edforge/api-client'
import { Button, ErrorState, InlineAlert, LoadingState } from '@edforge/ui'
import { useAuthStore } from '@/stores/auth.store'
import { useAppStore } from '@/stores/app.store'
import { useAccountCensus, useRoleMatrix, useUsers } from '@/hooks/useUsers'
import { useIsPabson } from '@/lib/settings/archetype'
import { COUNT_PARAMS } from '@/lib/users-access'
import { catalogFor, holdersByRole, roleAccess, sortRoles, summarizeRole } from '@/lib/role-matrix'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { useSetupBack } from '@/pages/settings/phone/shared'
import { RoleCard, goLink, type HeldCount } from '@/components/people/roles/RoleCard'

/** Who holds each role, counted once for every card; null for anyone but an organization admin. */
function useHeldCount(isAdmin: boolean): HeldCount | null {
  const census = useAccountCensus(isAdmin)
  const list = useUsers(COUNT_PARAMS, isAdmin)
  const holders = useMemo(() => (census.kind === 'counted' ? holdersByRole(list.data?.pages ?? []) : null), [census.kind, list.data])
  return isAdmin ? { kind: census.kind, holders } : null
}

function Lead({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useTranslation('settings')
  return (
    <Trans
      t={t}
      i18nKey="rolesPage.lead"
      components={
        isAdmin
          ? {
              access: <Link to="/settings/organization/access" search={{ tab: 'people' }} className={goLink} />,
              admins: <Link to="/settings/organization/access" search={{ tab: 'people', role: 'TenantAdmin' }} className={goLink} />,
            }
          : { access: <b className="font-semibold text-[rgb(var(--text-primary))]" />, admins: <span /> }
      }
    />
  )
}

function Roles({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const isPabson = useIsPabson()
  const { defaults, catalog } = useRoleMatrix(user?.id)
  const held = useHeldCount(isAdmin)

  const permissions = useMemo(() => catalogFor(catalog.data?.permissions ?? [], isPabson ? 'PABSON' : 'GENERIC'), [catalog.data, isPabson])
  const cards = useMemo(
    () =>
      sortRoles(defaults.data?.roles ?? []).map(({ role, permissions: patterns }) => {
        const areas = roleAccess(permissions, patterns)
        return { role, areas, summary: summarizeRole(areas) }
      }),
    [defaults.data, permissions],
  )

  const failed = defaults.error ?? catalog.error
  if (failed) {
    return isRefusal(failed) ? (
      <InlineAlert variant="info">{t('rolesPage.refused')}</InlineAlert>
    ) : (
      <ErrorState
        title={t('rolesPage.loadFailed')}
        action={
          <Button variant="outline" size="sm" onClick={() => { void defaults.refetch(); void catalog.refetch() }}>
            {t('rolesPage.retry')}
          </Button>
        }
      />
    )
  }
  if (!defaults.data || !catalog.data) return <LoadingState label={t('rolesPage.loading')} />
  if (cards.length === 0) return <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('rolesPage.empty')}</p>

  return (
    <>
      <ul aria-label={t('rolesPage.cardsLabel')} className="m-0 grid list-none grid-cols-1 items-start gap-4 p-0 md:grid-cols-2">
        {cards.map((card) => (
          <RoleCard key={card.role} role={card.role} areas={card.areas} summary={card.summary} held={held} />
        ))}
      </ul>
      <p className="m-0 max-w-3xl text-sm text-[rgb(var(--text-tertiary))]">{t('rolesPage.footer')}</p>
    </>
  )
}

export function RolesContent() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const checkPermission = usePermissionCheck()

  if (!user) return <Navigate to="/login" />
  const allowed = checkPermission({ action: 'manage', resource: 'settings', schoolId: activeSchoolId ?? undefined })
  if (!allowed) {
    return (
      <InlineAlert variant="info" title={t('rolesPage.denied.title')}>
        {t('rolesPage.denied.body')}
      </InlineAlert>
    )
  }
  const isAdmin = user.globalRole === 'TenantAdmin'

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 max-w-3xl text-sm text-[rgb(var(--text-secondary))]">
        <Lead isAdmin={isAdmin} />
      </p>
      <Roles isAdmin={isAdmin} />
    </div>
  )
}

export default function RolesPage() {
  const { t } = useTranslation('settings')
  const back = useSetupBack(t('root.back'), '/settings')
  const user = useAuthStore((s) => s.user)
  if (!user) return <Navigate to="/login" />

  return (
    <SettingsFrame title={t('rolesPage.title')} back={back}>
      <RolesContent />
    </SettingsFrame>
  )
}
