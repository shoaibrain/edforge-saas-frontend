/**
 * Roles & permissions (/settings/roles): what each school role can do by
 * default. The server is the source: each role's defaults (`GET /roles/defaults`)
 * read against the permission catalog. Read-only; who holds a role is chosen
 * in Users & access.
 *
 * "Held by N" counts the unfiltered `GET /users` list, which answers only an
 * organization admin and is counted only when read to its end within the page
 * cap; otherwise it reads "—".
 */

import type { AbacSchoolRole } from '@aibrains/shared-types'
import { useMemo, useState } from 'react'
import { Link, Navigate } from '@tanstack/react-router'
import { usePermissionCheck } from '@edforge/abac'
import { Trans, useTranslation } from '@edforge/i18n'
import { isRefusal } from '@edforge/api-client'
import { Button, ErrorState, InlineAlert, LoadingState, SegmentedControl, Select } from '@edforge/ui'
import { useAuthStore } from '@/stores/auth.store'
import { useAppStore } from '@/stores/app.store'
import { useAccountCensus, useRoleMatrix, useUsers } from '@/hooks/useUsers'
import { useIsPabson } from '@/lib/settings/archetype'
import { COUNT_PARAMS } from '@/lib/users-access'
import { buildMatrix, catalogFor, holdersByRole, sortRoles } from '@/lib/role-matrix'
import { cn } from '@/lib/utils'
import { SettingsCard, SettingsFrame } from '@/components/settings/SettingsShared'
import { MarkGlyph, RoleMatrixTable } from '@/components/settings/roles/RoleMatrix'

const NOBODY = 'none'
const goLink = 'whitespace-nowrap text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] no-underline hover:underline'

function HeldBy({ role, isAdmin }: { role: string; isAdmin: boolean }) {
  const { t } = useTranslation('settings')
  const census = useAccountCensus(isAdmin)
  const list = useUsers(COUNT_PARAMS, isAdmin)
  const holders = useMemo(() => (census.kind === 'counted' ? holdersByRole(list.data?.pages ?? []) : null), [census.kind, list.data])
  if (!isAdmin) return null
  if (census.kind === 'loading') return <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('rolesPage.heldCounting')}</span>
  const count = holders?.get(role) ?? 0
  return (
    <Link
      to="/settings/access"
      search={{ schoolRole: role as AbacSchoolRole }}
      className={goLink}
      title={holders ? undefined : t(census.kind === 'capped' ? 'rolesPage.heldCappedHint' : 'rolesPage.heldUnavailableHint')}
    >
      {holders ? (count === 0 ? t('rolesPage.heldNobody') : t('rolesPage.held', { count })) : t('rolesPage.heldNotCounted')}
    </Link>
  )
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
              access: <Link to="/settings/access" className={goLink} />,
              admins: <Link to="/settings/access" search={{ role: 'TenantAdmin' }} className={goLink} />,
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
  const [selected, setSelected] = useState('Principal')
  const [compare, setCompare] = useState<string | null>(null)
  const [onlyDifferences, setOnlyDifferences] = useState(false)

  const roles = useMemo(() => sortRoles(defaults.data?.roles ?? []), [defaults.data])
  const permissions = useMemo(() => catalogFor(catalog.data?.permissions ?? [], isPabson ? 'PABSON' : 'GENERIC'), [catalog.data, isPabson])
  const current = roles.find((r) => r.role === selected) ?? roles[0]
  const other = compare && compare !== current?.role ? roles.find((r) => r.role === compare) ?? null : null
  const matrix = useMemo(
    () => (current ? buildMatrix(permissions, current.permissions, other?.permissions ?? null, onlyDifferences) : null),
    [permissions, current, other, onlyDifferences],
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
  if (!current || !matrix) return null

  const roleName = (role: string) => t(`usersAccess.schoolRole.${role}`, { defaultValue: role })
  const name = roleName(current.role)
  const otherName = other ? roleName(other.role) : null
  const pick = (role: string) => {
    setSelected(role)
    if (compare === role) setCompare(null)
  }

  return (
    <>
      <div role="group" aria-label={t('rolesPage.rolesLabel')} className="flex flex-wrap items-center gap-1.5">
        {roles.map(({ role }) => {
          const on = role === current.role
          return (
            <button
              key={role}
              type="button"
              aria-pressed={on}
              onClick={() => pick(role)}
              className={cn(
                'inline-flex h-8 items-center rounded-full border px-3 text-sm',
                on
                  ? 'border-[rgb(var(--crayon-teal))] bg-[rgb(var(--crayon-teal-soft))] font-semibold text-[rgb(var(--crayon-teal-ink))]'
                  : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))]',
              )}
            >
              {roleName(role)}
            </button>
          )
        })}
      </div>

      <SettingsCard
        title={name}
        description={t(`rolesPage.about.${current.role}`, { defaultValue: '' }) || undefined}
        actions={<HeldBy role={current.role} isAdmin={isAdmin} />}
        footer={t('rolesPage.footer')}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-sm text-[rgb(var(--text-secondary))]">{t('rolesPage.compareWith')}</span>
          <Select
            aria-label={t('rolesPage.compareWith')}
            buttonClassName="min-w-48"
            value={other?.role ?? NOBODY}
            onChange={(v) => {
              setCompare(!v || v === NOBODY ? null : v)
              if (!v || v === NOBODY) setOnlyDifferences(false)
            }}
            options={[
              { value: NOBODY, label: t('rolesPage.compareNobody') },
              ...roles.filter((r) => r.role !== current.role).map((r) => ({ value: r.role, label: roleName(r.role) })),
            ]}
          />
          <span role="list" aria-label={t('rolesPage.legendLabel')} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[rgb(var(--text-secondary))]">
            {otherName ? (
              <>
                <span role="listitem" className="inline-flex items-center gap-1.5"><MarkGlyph mark="plus" />{t('rolesPage.legend.only', { role: name })}</span>
                <span role="listitem" className="inline-flex items-center gap-1.5"><MarkGlyph mark="minus" />{t('rolesPage.legend.only', { role: otherName })}</span>
              </>
            ) : (
              <>
                <span role="listitem" className="inline-flex items-center gap-1.5"><MarkGlyph mark="yes" />{t('rolesPage.legend.allowed')}</span>
                <span role="listitem" className="inline-flex items-center gap-1.5"><MarkGlyph mark="no" />{t('rolesPage.legend.notAllowed')}</span>
                <span role="listitem">{t('rolesPage.legend.blank')}</span>
              </>
            )}
          </span>
          {otherName && (
            <SegmentedControl
              className="ml-auto"
              aria-label={t('rolesPage.rowsLabel')}
              value={onlyDifferences ? 'diff' : 'all'}
              onChange={(v) => setOnlyDifferences(v === 'diff')}
              tabs={[
                { id: 'all', label: t('rolesPage.allRows') },
                { id: 'diff', label: t('rolesPage.onlyDifferences', { count: matrix.differences }) },
              ]}
            />
          )}
        </div>
        {matrix.areas.length === 0 && otherName ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('rolesPage.noDifferences', { role: name, other: otherName })}</p>
        ) : (
          <RoleMatrixTable areas={matrix.areas} roleName={name} otherName={otherName} />
        )}
      </SettingsCard>
    </>
  )
}

export default function RolesPage() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const checkPermission = usePermissionCheck()

  if (!user) return <Navigate to="/login" />
  const allowed = checkPermission({ action: 'manage', resource: 'settings', schoolId: activeSchoolId ?? undefined })
  if (!allowed) {
    return (
      <SettingsFrame title={t('rolesPage.title')} width="narrow">
        <InlineAlert variant="info" title={t('rolesPage.denied.title')}>
          {t('rolesPage.denied.body')}
        </InlineAlert>
      </SettingsFrame>
    )
  }
  const isAdmin = user.globalRole === 'TenantAdmin'

  return (
    <SettingsFrame title={t('rolesPage.title')} lead={<Lead isAdmin={isAdmin} />}>
      <Roles isAdmin={isAdmin} />
    </SettingsFrame>
  )
}
