/**
 * School switcher. "This school" in Settings is the school picked here.
 *
 * - Organization admins see every school, can find one, and can add or manage schools.
 * - Staff see the schools where they work. A teacher who is also a parent sees
 *   only the schools they work at: there is no "acting as" mode.
 * - Students and parents see their school, fixed.
 *
 * Tablet and desktop: a menu in the header. Phones: the school row of the
 * account sheet (#717 §10.3), which shows the same `SchoolChoiceList`.
 *
 * An organization admin with two or more schools gets "All schools" first
 * (P-6 board 2): it opens the Schools hub at /schools, where the trigger
 * reads All schools and picking a school also opens its Academics.
 *
 * Rows carry no school-year state: there is no per-school summary endpoint,
 * so it would take one call per row.
 */

import { useState, Fragment, type ReactNode } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import { Menu, MenuButton, MenuItems, MenuItem, Transition } from '@headlessui/react'
import { Search, Check, Plus, AlertCircle, Network, ChevronsUpDown, ChevronDown, LayoutGrid } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Monogram as UiMonogram, StatusBadge, useSheetNavigation } from '@edforge/ui'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { cn } from '../../lib/utils'
import { monogramOf } from '../../lib/shell-people'
import { isSchoolsHub } from '../schools/hub'
import { useApiImage } from '@edforge/api-client/photos'
import { logoOf } from '../../lib/school-logo'

const SEARCH_ABOVE = 3
/** Where a school opens from the hub: its Academics overview (P-6 board 2), the module's splat route. */
const OPEN_SCHOOL: string = '/academics'

const MARK = 'grid h-8 w-8 flex-none place-items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-xs font-bold text-[rgb(var(--text-secondary))]'

/**
 * A school's mark: its logo when it has one (R4B-7), else the shared Monogram
 * in the switcher's rounded square. The logo is decorative beside the name.
 */
export function Monogram({ name, logoUrl, className }: { name?: string; logoUrl?: string; className?: string }) {
  const logo = useApiImage(logoUrl)
  if (logo) return <img src={logo} alt="" className={cn(MARK, 'bg-[rgb(var(--background-primary))] object-contain p-0.5', className)} />
  return <UiMonogram text={monogramOf(name)} className={cn(MARK, className)} />
}

/** The number of schools in place of a school's monogram, for All schools. */
function CountMark({ n, className }: { n: string; className?: string }) {
  return (
    <UiMonogram
      text={n}
      className={cn('grid h-8 w-8 flex-none place-items-center rounded-lg bg-[rgb(var(--crayon-gold-soft))] text-xs font-bold tabular-nums text-[rgb(var(--crayon-gold-ink))]', className)}
    />
  )
}

/** The current path, and whether the hub opens from the switcher: an organization admin with two or more schools. */
function useHubChoice() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { schools, isTenantAdmin } = useSchoolChoices()
  const hasHub = isTenantAdmin && schools.length >= 2
  return { hasHub, onHub: hasHub && isSchoolsHub(pathname) }
}

/**
 * The list of schools with search, used by the header menu (`asMenu`, rows are
 * menu items) and by the phone account sheet (plain buttons).
 */
export function SchoolChoiceList({ asMenu, onDone }: { asMenu: boolean; onDone?: () => void }) {
  const { t, i18n } = useTranslation('nav')
  const { schools, activeSchoolId, isTenantAdmin, isTransitioning, roleLabel, choose } = useSchoolChoices()
  const { hasHub, onHub } = useHubChoice()
  const [query, setQuery] = useState('')
  const sheetNav = useSheetNavigation()
  const leave = sheetNav.replace ? sheetNav.closeForNavigation : onDone

  const needle = query.trim().toLowerCase()
  const filtered = needle ? schools.filter((s) => s.name.toLowerCase().includes(needle) || s.code?.toLowerCase().includes(needle)) : schools
  const rowWrap = (key: string, node: ReactNode, disabled = false) =>
    asMenu ? (
      <MenuItem key={key} disabled={disabled}>
        {node}
      </MenuItem>
    ) : (
      <Fragment key={key}>{node}</Fragment>
    )

  const count = localDigits(schools.length, i18n.language)
  const rowClass =
    'grid min-h-13 w-full grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-2.5 px-3.5 py-1.5 text-left text-[rgb(var(--text-primary))] no-underline data-[focus]:bg-[rgb(var(--background-primary))] data-[disabled]:opacity-60 disabled:opacity-60'

  return (
    <>
      {(hasHub || schools.length > SEARCH_ABOVE) && (
        <label className="m-2.5 flex h-11 items-center gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-2.5 text-[rgb(var(--text-tertiary))]">
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">{t('schoolSwitcher.find')}</span>
          <input
            // allow-native-form-control: a bare find field inside the menu's own bordered pill; Input would add a second shell
            type="text"
            placeholder={t('schoolSwitcher.find')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => asMenu && e.key !== 'Escape' && e.stopPropagation()}
            className="flex-1 border-0 bg-transparent text-sm text-[rgb(var(--text-primary))] outline-none placeholder:text-[rgb(var(--text-tertiary))] phone:text-base"
          />
        </label>
      )}
      {hasHub && !needle && (
        <div className="pb-1">
          {rowWrap(
            'all',
            <Link
              to="/schools"
              replace={sheetNav.replace}
              aria-current={onHub ? 'page' : undefined}
              onClick={() => {
                setQuery('')
                leave?.()
              }}
              className={rowClass}
            >
              <CountMark n={count} />
              <span className="min-w-0">
                <b className="block break-words text-sm font-semibold text-[rgb(var(--text-primary))]">{t('schoolSwitcher.allSchools')}</b>
                <span className="block break-words text-xs text-[rgb(var(--text-secondary))]">{t('schoolSwitcher.schoolCount', { count: schools.length, n: count })}</span>
              </span>
              <span className="flex items-center">{onHub && <Check className="h-4.5 w-4.5 text-[rgb(var(--tint-ink))]" aria-label={t('schoolSwitcher.current')} />}</span>
            </Link>,
          )}
        </div>
      )}
      {asMenu && (
        <div className="px-3.5 pb-1 pt-1.5 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
          {hasHub ? t('schoolSwitcher.schools') : isTenantAdmin ? t('schoolSwitcher.allSchools') : t('schoolSwitcher.yourSchools')}
        </div>
      )}
      <div className={cn('pb-1', asMenu && 'max-h-72 overflow-y-auto')}>
        {filtered.length === 0 ? (
          <p className="px-3.5 py-5 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('schoolSwitcher.noneFound')}</p>
        ) : (
          filtered.map((school) => {
            // On the hub no single school is current: All schools is.
            const isSelected = !onHub && school.id === activeSchoolId
            const body = (
              <>
                <Monogram name={school.name} logoUrl={logoOf(school)} />
                <span className="min-w-0">
                  <b className="block break-words text-sm font-semibold text-[rgb(var(--text-primary))]">{school.name}</b>
                  <span className="block break-words text-xs text-[rgb(var(--text-secondary))]">{roleLabel(school.id) ?? school.code}</span>
                </span>
                <span className="flex items-center gap-2">
                  {school.status === 'setup' && <StatusBadge tone="neutral">{t('schoolSwitcher.settingUp')}</StatusBadge>}
                  {isSelected && <Check className="h-4.5 w-4.5 text-[rgb(var(--tint-ink))]" aria-label={t('schoolSwitcher.current')} />}
                </span>
              </>
            )
            // From the hub, picking a school makes it active and opens its Academics (P-6 board 2).
            if (onHub) {
              return rowWrap(
                school.id,
                <Link
                  to={OPEN_SCHOOL}
                  replace={sheetNav.replace}
                  onClick={() => {
                    if (school.id !== activeSchoolId) choose(school.id)
                    setQuery('')
                    leave?.()
                  }}
                  className={rowClass}
                >
                  {body}
                </Link>,
                isTransitioning,
              )
            }
            return rowWrap(
              school.id,
              <button
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                disabled={!asMenu && isTransitioning}
                onClick={() => {
                  choose(school.id)
                  setQuery('')
                  onDone?.()
                }}
                className={rowClass}
              >
                {body}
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
              replace={sheetNav.replace}
              onClick={leave}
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
              replace={sheetNav.replace}
              onClick={leave}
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
}

/** The header menu (tablet and desktop). `compact` shows only the monogram, for the tablet rail. */
export function SchoolSwitcher({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation('nav')
  const { t: tSettings } = useTranslation('settings')
  const { user, schools, hasAnySchool, activeSchool, isTenantAdmin, isStudentOrParent, isLoading, isTransitioning, roleLabel } = useSchoolChoices()
  const { onHub } = useHubChoice()

  if (!user) return null

  if (!isLoading && !hasAnySchool) {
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
      <div className="flex min-h-10 items-center gap-2 px-2">
        <Monogram name={activeSchool.name} logoUrl={logoOf(activeSchool)} />
        <span className="min-w-0 leading-tight">
          <b title={activeSchool.name} className="block max-w-48 truncate text-sm font-semibold text-[color:var(--shell-school-name)]">{activeSchool.name}</b>
          <span className="block truncate text-2xs text-[color:var(--shell-school-code)]">{activeSchool.code}</span>
        </span>
      </div>
    )
  }

  if (isLoading || (hasAnySchool && !activeSchool)) {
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

  const count = localDigits(schools.length, i18n.language)
  const triggerName = onHub ? t('schoolSwitcher.allSchools') : activeSchool?.name
  const triggerSub = onHub
    ? t('schoolSwitcher.schoolCount', { count: schools.length, n: count })
    : isTenantAdmin
      ? tSettings('usersAccess.globalRole.TenantAdmin')
      : (activeSchool && roleLabel(activeSchool.id)) || activeSchool?.code
  const triggerLabel = t('schoolSwitcher.label', { school: triggerName ?? '' })

  return (
    <Menu as="div" className="relative">
      <MenuButton
        // Named by what it shows when it shows words (WCAG 2.5.3), by the label when compact.
        aria-label={compact ? triggerLabel : undefined}
        className="flex min-h-11 min-w-11 flex-shrink-0 cursor-pointer items-center gap-2.5 rounded-lg py-1 pl-1 pr-2 text-left transition-colors hover:bg-[var(--shell-ni-hover)] data-[open]:bg-[var(--shell-ni-hover)]"
      >
        {onHub ? <CountMark n={count} /> : <Monogram name={activeSchool?.name} logoUrl={logoOf(activeSchool)} className={cn(isTransitioning && 'animate-pulse')} />}
        {!compact && (
          <span className="min-w-0 leading-tight">
            <b title={triggerName} className="block max-w-48 truncate text-sm font-semibold text-[color:var(--shell-school-name)]">
              {triggerName || t('schoolSwitcher.choose')}
            </b>{' '}
            <span className="block max-w-48 truncate text-xs text-[color:var(--shell-school-code)]">
              {isTransitioning ? t('schoolSwitcher.switching') : triggerSub}
            </span>
          </span>
        )}
        {!compact && (
          <>
            {' '}
            <span className="sr-only">{t('schoolSwitcher.switch')}</span>
          </>
        )}
        <ChevronsUpDown className="h-4 w-4 flex-none text-[color:var(--shell-school-code)]" aria-hidden="true" />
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
          <SchoolChoiceList asMenu />
        </MenuItems>
      </Transition>
    </Menu>
  )
}

/**
 * The sidebar's head (D-16, SC rules): the school, as who you are, with your
 * role beneath. It is a switcher only with two or more schools; with one it
 * is not a button and there is no All schools. On the Schools hub it names
 * the group, never one school (SC-9). Folded to the rail, the mark alone.
 */
export function SidebarSchoolHead() {
  const { t, i18n } = useTranslation('nav')
  const { t: tSettings } = useTranslation('settings')
  const { user, schools, activeSchool, isTenantAdmin, isLoading, isTransitioning, roleLabel } = useSchoolChoices()
  const { hasHub, onHub } = useHubChoice()
  if (!user) return null

  if (isLoading && !activeSchool) {
    return (
      <div className="school-h" role="status" aria-live="polite">
        <span className="sr-only">{t('schoolSwitcher.loading')}</span>
        <span aria-hidden="true" className="mk animate-pulse" />
        <span aria-hidden="true" className="sh-tx">
          <span className="block h-3 w-24 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" />
        </span>
      </div>
    )
  }

  const count = localDigits(schools.length, i18n.language)
  const role = isTenantAdmin ? tSettings('usersAccess.globalRole.TenantAdmin') : activeSchool ? roleLabel(activeSchool.id) : undefined
  const name = onHub ? t('schoolSwitcher.allSchoolsCount', { n: count }) : activeSchool?.name ?? t('schoolSwitcher.noSchool')
  const mark = onHub ? (
    <span className="mk" aria-hidden="true">
      <LayoutGrid className="h-4 w-4" />
    </span>
  ) : (
    <SchoolMark name={activeSchool?.name} logoUrl={logoOf(activeSchool)} pulse={isTransitioning} />
  )
  const words = (
    <span className="sh-tx">
      <b>{name}</b>
      <small>{isTransitioning ? t('schoolSwitcher.switching') : role}</small>
    </span>
  )

  if (schools.length < 2 && !hasHub) {
    return (
      <div className="school-h" title={name} data-school-head="">
        {mark}
        {words}
      </div>
    )
  }
  return (
    <Menu as="div" className="relative w-full">
      <MenuButton className="school-h" title={name} aria-label={t('schoolSwitcher.label', { school: name })} data-school-head="">
        {mark}
        {words}
        <ChevronsUpDown className="sh-chev" aria-hidden="true" />
      </MenuButton>
      <MenuItems
        anchor="bottom start"
        aria-label={t('schoolSwitcher.label', { school: name })}
        className="z-50 w-90 overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] shadow-popover [--anchor-gap:4px] focus:outline-none"
      >
        <SchoolChoiceList asMenu />
      </MenuItems>
    </Menu>
  )
}

/**
 * The school under a page's title (kit `.sline`) on a phone and a tablet in the
 * hand, where there is no sidebar head: the school's name and a chevron that
 * opens the same list. Nothing with one school: there is nothing to switch.
 */
export function SchoolLine({ className }: { className?: string }) {
  const { t } = useTranslation('nav')
  const { schools, activeSchool } = useSchoolChoices()
  if (schools.length < 2 || !activeSchool) return null
  const label = t('schoolSwitcher.label', { school: activeSchool.name })
  return (
    <Menu as="div" className={cn('relative', className)}>
      <MenuButton className="inline-flex min-h-8 items-center gap-1 rounded-lg text-start text-base text-[rgb(var(--text-secondary))]" aria-label={label}>
        {activeSchool.name}
        <ChevronDown className="h-4 w-4 flex-none" aria-hidden="true" />
      </MenuButton>
      <MenuItems
        anchor="bottom start"
        aria-label={label}
        className="z-50 w-90 overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] shadow-popover [--anchor-gap:4px] focus:outline-none"
      >
        <SchoolChoiceList asMenu />
      </MenuItems>
    </Menu>
  )
}

/** The school's mark in the sidebar head: its logo, else its initials on the quiet tile. */
function SchoolMark({ name, logoUrl, pulse }: { name?: string; logoUrl?: string; pulse?: boolean }) {
  const logo = useApiImage(logoUrl)
  return (
    <span className={cn('mk', pulse && 'animate-pulse')} aria-hidden="true">
      {logo ? <img src={logo} alt="" /> : monogramOf(name)}
    </span>
  )
}
