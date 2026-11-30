/**
 * School switcher, in the header. "This school" in Settings is the school
 * picked here.
 *
 * - Organization admins see every school, can find one, and can add or manage schools.
 * - Staff see the schools where they work. A teacher who is also a parent sees
 *   only the schools they work at: there is no "acting as" mode.
 * - Students and parents see their school, fixed.
 *
 * Rows carry no school-year state: there is no per-school summary endpoint,
 * so it would take one call per row.
 */

import { useState, Fragment, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, MenuButton, MenuItems, MenuItem, Transition } from '@headlessui/react'
import { useQuery } from '@tanstack/react-query'
import { Search, Check, Plus, AlertCircle, Network, ChevronsUpDown } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Sheet, StatusBadge } from '@edforge/ui'
import type { School as SchoolType } from '@edforge/types'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'
import { tenantService } from '../../services/tenant.service'
import { useShell } from '../../lib/shell-context'
import { cn } from '../../lib/utils'
import { isPortalRole, monogramOf, rolesAt, workSchoolIds } from '../../lib/shell-people'

const SEARCH_ABOVE = 3

function Monogram({ name, className }: { name?: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid h-8 w-8 flex-none place-items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-xs font-bold text-[rgb(var(--text-secondary))]',
        className,
      )}
    >
      {monogramOf(name)}
    </span>
  )
}

/**
 * `menu` (tablet / desktop header) anchors the list under the trigger; `sheet`
 * (phones) opens it as a swipeable bottom sheet. `compact` shows only the
 * monogram, for the landscape phone bar.
 */
export function SchoolSwitcher({ variant = 'menu', compact = false }: { variant?: 'menu' | 'sheet'; compact?: boolean }) {
  const { t } = useTranslation('nav')
  const { t: tSettings } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  // Explicit switches go through the shell wrapper so "last used" is recorded
  const { setActiveSchool } = useShell()
  const isTransitioning = useAppStore((s) => s.isSchoolTransitioning)
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)

  const { data: allSchools = [], isLoading } = useQuery({
    queryKey: ['schools', user?.tenantId],
    queryFn: () => tenantService.getSchools(user?.tenantId || ''),
    enabled: !!user?.tenantId,
    staleTime: 5 * 60 * 1000,
  })

  const schoolsArray: SchoolType[] = Array.isArray(allSchools) ? allSchools : []

  if (!user) return null

  const isTenantAdmin = user.globalRole === 'TenantAdmin'
  const workIds = workSchoolIds(user)
  const isStudentOrParent = !isTenantAdmin && workIds.length === 0 && Object.keys(user.assignments ?? {}).length > 0
  // The active school always shows, so nobody is left on a school they can't pick again.
  const visibleSchools = isTenantAdmin ? schoolsArray : schoolsArray.filter((s) => workIds.includes(s.id) || s.id === activeSchoolId)
  const activeSchool = schoolsArray.find((s) => s.id === activeSchoolId)

  const roleLabel = (schoolId: string): string | undefined => {
    const roles = rolesAt(user, schoolId).filter((role) => !isPortalRole(role))
    return roles.length > 0 ? roles.map((role) => tSettings(`usersAccess.schoolRole.${role}`)).join(', ') : undefined
  }
  const triggerSub = isTenantAdmin
    ? tSettings('usersAccess.globalRole.TenantAdmin')
    : (activeSchool && roleLabel(activeSchool.id)) || activeSchool?.code

  const needle = query.trim().toLowerCase()
  const filteredSchools = needle
    ? visibleSchools.filter((s) => s.name.toLowerCase().includes(needle) || s.code?.toLowerCase().includes(needle))
    : visibleSchools

  if (!isLoading && schoolsArray.length === 0) {
    if (isTenantAdmin) {
      return (
        <Link
          to="/settings/organization/schools/new"
          search={{ leaId: undefined }}
          className="flex h-10 items-center gap-2 rounded-lg px-2 text-xs font-medium text-[color:var(--shell-text-2)] no-underline"
        >
          <span className="grid h-7 w-7 place-items-center rounded-lg border border-dashed border-[rgb(var(--border-focus)/0.40)]">
            <Plus className="h-3.5 w-3.5 text-[rgb(var(--tint-ink))]" aria-hidden="true" />
          </span>
          {t('schoolSwitcher.createSchool')}
        </Link>
      )
    }
    return (
      <div className="flex h-10 items-center gap-2 px-2">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-[rgb(var(--state-warning-bg))]">
          <AlertCircle className="h-3.5 w-3.5 text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />
        </span>
        <span className="text-xs text-[color:var(--shell-text-3)]">{t('schoolSwitcher.noSchool')}</span>
      </div>
    )
  }

  if (isStudentOrParent && activeSchool) {
    return (
      <div className="flex h-10 items-center gap-2 px-2">
        <Monogram name={activeSchool.name} />
        <span className="min-w-0 leading-tight">
          <b className="block max-w-40 truncate text-sm font-semibold text-[color:var(--shell-school-name)]">{activeSchool.name}</b>
          <span className="block truncate text-2xs text-[color:var(--shell-school-code)]">{activeSchool.code}</span>
        </span>
      </div>
    )
  }

  // Also covers schools loaded but the active school still resolving: never a "choose" label for a resolvable state.
  if (isLoading || (schoolsArray.length > 0 && !activeSchool)) {
    return (
      <div className="flex h-10 items-center gap-2 px-2" role="status" aria-live="polite">
        <span className="sr-only">{t('schoolSwitcher.loading')}</span>
        <div aria-hidden="true" className="h-8 w-8 flex-shrink-0 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />
        <div aria-hidden="true" className="space-y-1">
          <div className="h-3 w-20 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" />
          <div className="h-2 w-12 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" />
        </div>
      </div>
    )
  }

  const asMenu = variant === 'menu'
  const closeSheet = () => {
    setSheetOpen(false)
    setQuery('')
  }
  const listLabel = isTenantAdmin ? t('schoolSwitcher.allSchools') : t('schoolSwitcher.yourSchools')
  const triggerLabel = t('schoolSwitcher.label', { school: activeSchool?.name ?? '' })
  const rowWrap = (key: string, node: ReactNode, disabled = false) =>
    asMenu ? (
      <MenuItem key={key} disabled={disabled}>
        {node}
      </MenuItem>
    ) : (
      <Fragment key={key}>{node}</Fragment>
    )

  const trigger = (
    <>
      <Monogram name={activeSchool?.name} className={cn(isTransitioning && 'animate-pulse')} />
      {!compact && (
        <span className="min-w-0 leading-tight">
          <b className="block max-w-40 truncate text-sm font-semibold text-[color:var(--shell-school-name)]">
            {activeSchool?.name || t('schoolSwitcher.choose')}
          </b>
          <span className="block max-w-40 truncate text-xs text-[color:var(--shell-school-code)]">
            {isTransitioning ? t('schoolSwitcher.switching') : triggerSub}
          </span>
        </span>
      )}
      <ChevronsUpDown className="h-4 w-4 flex-none text-[color:var(--shell-school-code)]" aria-hidden="true" />
    </>
  )
  const triggerClass =
    'flex h-11 min-w-11 flex-shrink-0 cursor-pointer items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 text-left transition-colors hover:bg-[var(--shell-ni-hover)] data-[open]:bg-[var(--shell-ni-hover)]'

  const list = (
    <>
      {visibleSchools.length > SEARCH_ABOVE && (
        <label className="m-2.5 flex h-11 items-center gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-2.5 text-[rgb(var(--text-tertiary))]">
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">{t('schoolSwitcher.find')}</span>
          <input
            type="text"
            placeholder={t('schoolSwitcher.find')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => asMenu && e.key !== 'Escape' && e.stopPropagation()}
            className="flex-1 border-0 bg-transparent text-sm text-[rgb(var(--text-primary))] outline-none placeholder:text-[rgb(var(--text-tertiary))] phone:text-base"
          />
        </label>
      )}
      {asMenu && (
        <div className="px-3.5 pb-1 pt-1.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">{listLabel}</div>
      )}
      <div className={cn('pb-1', asMenu && 'max-h-72 overflow-y-auto')}>
        {filteredSchools.length === 0 ? (
          <p className="px-3.5 py-5 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('schoolSwitcher.noneFound')}</p>
        ) : (
          filteredSchools.map((school) => {
            const isSelected = school.id === activeSchoolId
            return rowWrap(
              school.id,
              <button
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                disabled={!asMenu && isTransitioning}
                onClick={() => {
                  setActiveSchool(school.id)
                  if (asMenu) setQuery('')
                  else closeSheet()
                }}
                className="grid min-h-13 w-full grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-2.5 px-3.5 py-1.5 text-left data-[focus]:bg-[rgb(var(--background-primary))] data-[disabled]:opacity-60 disabled:opacity-60"
              >
                <Monogram name={school.name} />
                <span className="min-w-0">
                  <b className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{school.name}</b>
                  <span className="block truncate text-xs text-[rgb(var(--text-secondary))]">{roleLabel(school.id) ?? school.code}</span>
                </span>
                <span className="flex items-center gap-2">
                  {school.status === 'setup' && <StatusBadge tone="info">{t('schoolSwitcher.settingUp')}</StatusBadge>}
                  {isSelected && <Check className="h-4.5 w-4.5 text-[rgb(var(--tint-ink))]" aria-label={t('schoolSwitcher.current')} />}
                </span>
              </button>,
              isTransitioning,
            )
          })
        )}
      </div>
      {isTenantAdmin && (
        <div className="border-t border-[rgb(var(--border-secondary))] py-1">
          {rowWrap(
            'new',
            <Link
              to="/settings/organization/schools/new"
              search={{ leaId: undefined }}
              onClick={asMenu ? undefined : closeSheet}
              className="flex min-h-11 items-center gap-3 px-3.5 text-sm text-[rgb(var(--text-primary))] no-underline data-[focus]:bg-[rgb(var(--background-primary))]"
            >
              <Plus className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
              {t('schoolSwitcher.newSchool')}
            </Link>,
          )}
          {rowWrap(
            'manage',
            <Link
              to="/settings/organization"
              onClick={asMenu ? undefined : closeSheet}
              className="flex min-h-11 items-center gap-3 px-3.5 text-sm text-[rgb(var(--text-primary))] no-underline data-[focus]:bg-[rgb(var(--background-primary))]"
            >
              <Network className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
              {t('schoolSwitcher.manageSchools')}
            </Link>,
          )}
        </div>
      )}
    </>
  )

  if (!asMenu) {
    return (
      <>
        <button type="button" aria-label={triggerLabel} aria-haspopup="dialog" onClick={() => setSheetOpen(true)} className={triggerClass}>
          {trigger}
        </button>
        <Sheet open={sheetOpen} onClose={closeSheet} title={listLabel} padded={false}>
          {list}
        </Sheet>
      </>
    )
  }

  return (
    <Menu as="div" className="relative">
      <MenuButton aria-label={triggerLabel} className={triggerClass}>
        {trigger}
      </MenuButton>

      <Transition
        as={Fragment}
        enter="transition ease-out duration-150"
        enterFrom="opacity-0 scale-95"
        enterTo="opacity-100 scale-100"
        leave="transition ease-in duration-100"
        leaveFrom="opacity-100 scale-100"
        leaveTo="opacity-0 scale-95"
      >
        <MenuItems
          anchor="bottom start"
          aria-label={triggerLabel}
          className="z-50 w-90 overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] shadow-popover [--anchor-gap:8px] focus:outline-none"
        >
          {list}
        </MenuItems>
      </Transition>
    </Menu>
  )
}
