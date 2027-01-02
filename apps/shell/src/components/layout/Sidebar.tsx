/**
 * The desktop sidebar (D-16, N-12) and, folded, its 68px rail: one idea, who
 * you are and the few places your job lives.
 *
 * - The school at the head, as who you are (a switcher only with two or more
 *   schools, SidebarSchoolHead).
 * - The persona's places (lib/persona-places) with their Needs you counts, in
 *   EdForge's own glyphs (DK-14): line at rest, filled with ink where you
 *   are. Inside a module the module opens in place, its pages under it.
 * - Calendar and Settings below the line, and you at the foot, opening the
 *   account menu (N-3).
 *
 * Folded (⌘\, or a tablet with a pointer), the same places show as glyphs in
 * 48px targets with their names as tooltips; the counts stay. Students and
 * parents keep their portal's places under Home.
 *
 * In the v2 frame the places are the design's (places/nav.json, app/host.js
 * `sidebar`): the role's dock and more in the Main list, Messages and Settings
 * under the line, and the module of the role's dock whose page you are on open
 * in place with its pages.
 */
import { useAssigned } from '../../config/place-assignments'
import { Fragment, useMemo, type ComponentProps, type ReactNode } from 'react'
import { useLinkProps, useRouterState } from '@tanstack/react-router'
import { Home } from 'lucide-react'
import { Avatar, PlaceGlyph, Tooltip, hasPlaceGlyph } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { NavItem, NavItemGroup } from '../../config/sidebar-modules'
import { v2FrameOn, v2NavGroups, v2Role, v2Side, type V2Side } from '../../config/nav-v2'
import { useNavItemLabel, useShellNav } from '../../hooks/useShellNav'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { useBadgeWords, useNavBadges } from '../../hooks/useNavBadges'
import { useV2Needs } from '../../hooks/useV2Needs'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { roleLineOf } from '../../lib/shell-people'
import { AccountMenu } from './AccountMenu'
import { SidebarSchoolHead } from './SchoolSwitcher'
import './sidebar.css'
import { navTarget } from '@/lib/nav-target'

function PlaceIcon({ item, on }: { item: NavItem; on: boolean }) {
  if (item.glyph && hasPlaceGlyph(item.glyph)) return <PlaceGlyph id={item.glyph} on={on} />
  const Icon = item.icon
  return <Icon aria-hidden="true" strokeWidth={on ? 2.1 : 1.75} />
}

/** A name for a folded rail's glyph: a tooltip, since the word is hidden (sidebar rail tooltips stay). */
function Named({ folded, label, children }: { folded: boolean; label: string; children: ReactNode }) {
  return folded ? (
    <Tooltip content={label} side="right" sideOffset={10} className="block">
      {children}
    </Tooltip>
  ) : (
    <>{children}</>
  )
}

/**
 * A sidebar link whose selection is the sidebar's own (useShellNav). The router's Link marks any link to the
 * current URL aria-current="page", so a module's place and its Overview (both /academics) were both drawn
 * selected; here only `on` says which row is the page.
 */
function SideLink({ to, on, ...rest }: Omit<ComponentProps<'a'>, 'href'> & { to: string; on: boolean }) {
  const { 'aria-current': _routerCurrent, 'data-status': _routerStatus, className: _routerClass, ...link } = useLinkProps(navTarget(to) as never) as ComponentProps<'a'> & { 'data-status'?: string }
  return <a {...link} {...rest} aria-current={on ? 'page' : undefined} />
}

function Place({ item, on, open, badge, folded }: { item: NavItem; on: boolean; open?: boolean; badge?: number; folded: boolean }) {
  const labelOf = useNavItemLabel()
  const words = useBadgeWords()
  const label = labelOf(item)
  return (
    <Named folded={folded} label={label}>
      <SideLink
        to={item.href ?? '#'}
        on={on}
        className="sb"
        aria-label={badge ? words.label(label, badge) : folded ? label : undefined}
        data-expanded={open || undefined}
        data-sidebar-item={item.id}
      >
        <PlaceIcon item={item} on={on} />
        <span className="sb-l">{label}</span>
        {badge ? ' ' : null}
        {badge ? (
          <span aria-hidden="true" className="sbcount" data-sidebar-badge="">
            {words.figure(badge)}
          </span>
        ) : null}
      </SideLink>
    </Named>
  )
}

/** The open module's pages, indented under its place. */
function Pages({ groups, activeId, badges }: { groups: NavItemGroup[]; activeId: string | null; badges: ReadonlyMap<string, number> }) {
  const labelOf = useNavItemLabel()
  const words = useBadgeWords()
  return (
    <div className="subs">
      {groups.flatMap((g) => g.items).map((item) => {
        const label = labelOf(item)
        const badge = badges.get(item.id)
        return (
          <SideLink
            key={item.id}
            to={item.href ?? '#'}
            on={item.id === activeId}
            className="sb sub2"
            aria-label={badge ? words.label(label, badge) : undefined}
            data-sidebar-item={item.id}
          >
            <span className="sb-l">{label}</span>
            {badge ? ' ' : null}
            {badge ? (
              <span aria-hidden="true" className="sbcount" data-sidebar-badge="">
                {words.figure(badge)}
              </span>
            ) : null}
          </SideLink>
        )
      })}
    </div>
  )
}

/** You, at the foot: your photo or initials, name and role; it opens the account menu. */
function You() {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const avatarSrc = useCurrentUserAvatar()
  useAssigned()
  if (!user) return null
  const name = user.displayName || user.name
  const role = roleLineOf(user, schoolId, undefined, t)
  // The row shows your name and role, so its accessible name carries both (WCAG 2.5.3).
  const label = role ? t('userMenu.labelWithRole', { name, role }) : t('userMenu.label', { name })
  return (
    <div className="acct-wrap">
      <AccountMenu label={label} className="sb acct">
        <Avatar decorative name={user.name} src={avatarSrc} className="ef-side-av" />
        <span className="acct-tx">
          <b>{name}</b>{' '}
          <small>{role}</small>
        </span>
      </AccountMenu>
    </div>
  )
}

/** Students, parents and no school: Home above their portal's places. */
function Portal({ groups, activeId, folded }: { groups: NavItemGroup[]; activeId: string | null; folded: boolean }) {
  const { t } = useTranslation('nav')
  const home: NavItem = { id: 'home', label: t('home'), labelKey: 'home', href: '/home', icon: Home, glyph: 'today' }
  return (
    <>
      {/* A family's own Today is one of its places (familySidebarGroups); others keep Home above their portal. */}
      {!groups.some((g) => g.items.some((i) => i.id === 'home')) && <Place item={home} on={activeId === null} folded={folded} />}
      {groups.map((group) => (
        <Fragment key={group.id}>
          {group.separated && <div className="sep" aria-hidden="true" />}
          {group.items.map((item) => (
            <Place key={item.id} item={item} on={activeId === item.id} folded={folded} />
          ))}
        </Fragment>
      ))}
    </>
  )
}

export interface SidebarProps {
  /** Folded to the 68px rail (⌘\, N-12; a tablet with a pointer). */
  folded?: boolean
}

const NONE: NavItemGroup[] = []

const NO_BADGES: ReadonlyMap<string, number> = new Map()

/** Settings pages drawn without the section list under Settings, which leads back to it. */
const DRAWN_WITHOUT_SECTIONS: ReadonlySet<string> = new Set(['student-photos', 'transport-rules'])

/** The v2 frame's sidebar for the person, with its places already through the ABAC filter; null outside it. */
function useV2Side(): { side: V2Side; items: ReadonlyMap<string, NavItem>; needs: ReadonlyMap<string, number> } | null {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  useAssigned()
  const role = v2FrameOn() ? v2Role(user, schoolId) : null
  const groups = useSecureNavGroups(role ? v2NavGroups(role) : NONE)
  const items = useMemo(() => new Map(groups.flatMap((g) => g.items).map((item) => [item.id, item])), [groups])
  const needs = useV2Needs(role, items.has('people'))
  return useMemo(() => (role ? { side: v2Side(pathname, role), items, needs } : null), [role, pathname, items, needs])
}

export function Sidebar({ folded = false }: SidebarProps) {
  const nav = useShellNav()
  const settingsView = useRouterState({ select: (s) => (s.location.search as { view?: string }).view })
  const v2 = useV2Side()
  // The v2 frame draws its own figures (useV2Needs), so the old places' badges are asked for no one.
  const oldPersona = v2 ? null : nav.persona
  const placeBadges = useNavBadges({ kind: 'places', moduleId: 'home', persona: oldPersona, activeId: nav.kind === 'places' ? nav.activeId : null })
  const pageBadges = useNavBadges({ ...nav, persona: oldPersona })
  const portal = nav.persona === null
  // Places above the line, then Calendar and Settings below it.
  const above = nav.places.filter((g) => !g.separated)
  const below = nav.places.filter((g) => g.separated)

  const row = (item: NavItem) => {
    const open = nav.kind === 'module' && nav.placeId === item.id
    return (
      <Fragment key={item.id}>
        <Place item={item} on={nav.placeId === item.id && (nav.kind === 'places' || folded)} open={open && !folded} badge={open ? undefined : placeBadges.get(item.id)} folded={folded} />
        {open && !folded && <Pages groups={nav.groups} activeId={nav.activeId} badges={pageBadges} />}
      </Fragment>
    )
  }

  if (v2) {
    const { side, items, needs } = v2
    const inModule = (id: string) => (side.module ? id.slice(side.module.length + 1) : id)
    const pages: NavItemGroup[] = [{ id: 'v2-pages', items: side.pages.flatMap((page) => {
      const id = items.has(page) ? page : side.or[page]
      return id && items.has(id) ? [{ ...items.get(id)!, id: inModule(id) }] : []
    }) }]
    // A page with no drawing keeps the sections under Settings: nothing else lists them on a computer.
    // Grading has no row in the section list, so its address names it.
    const settings = side.lit === 'settings' && nav.moduleId === 'settings' && settingsView !== 'grading' && !DRAWN_WITHOUT_SECTIONS.has(nav.activeId ?? '')
    const v2Row = (id: string) => {
      const item = items.get(id)
      if (!item) return null
      const open = side.module === id
      return (
        <Fragment key={id}>
          <Place item={item} on={side.lit === id || (folded && open)} open={open && !folded} badge={needs.get(id)} folded={folded} />
          {/* A module's places carry no badge in the design. */}
          {open && !folded && <Pages groups={pages} activeId={side.lit && inModule(side.lit)} badges={NO_BADGES} />}
          {id === 'settings' && settings && !folded && <Pages groups={nav.groups} activeId={nav.activeId} badges={NO_BADGES} />}
        </Fragment>
      )
    }
    return (
      <aside className="ef-side" data-folded={folded || undefined} data-shell-sidebar="" aria-label="Navigation">
        <SidebarSchoolHead />
        <nav className="sbnav" aria-label="Main">
          {side.above.map(v2Row)}
        </nav>
        <div className="sep" aria-hidden="true" />
        {side.below.map(v2Row)}
        <span className="grow" />
        <You />
      </aside>
    )
  }

  return (
    <aside className="ef-side" data-folded={folded || undefined} data-shell-sidebar="" aria-label="Navigation">
      <SidebarSchoolHead />
      <nav className="sbnav" aria-label="Main">
        {portal ? <Portal groups={nav.groups} activeId={nav.activeId} folded={folded} /> : above.flatMap((g) => g.items).map(row)}
      </nav>
      {!portal && below.length > 0 && (
        <>
          <div className="sep" aria-hidden="true" />
          <div className="sbnav">{below.flatMap((g) => g.items).map(row)}</div>
        </>
      )}
      <span className="grow" />
      <You />
    </aside>
  )
}
