/**
 * The desktop sidebar (≥ 1024 px, 240 px): the persona's places (P-4, S7-05).
 *
 * - Level 1: the persona's places (lib/persona-places), the accountant's
 *   "Also in Finance", then Calendar and Settings below a rule. Today is lit
 *   on /home; a pushed screen lights the place that owns it.
 * - Level 2 (the admin and the principal inside a module; Settings for
 *   everyone): "‹ Today", the module's name, then its places and its Setup
 *   group. A pushed screen lights its place; a page reached by a link from
 *   the Overview lights the Overview.
 * - Students, parents and no school: their role's home module, under Home.
 *
 * The model is useShellNav's, the one the tablet rail draws. Icon motion
 * comes from @edforge/ui/motion and @edforge/theme (icon-motion.css): an item
 * animates only when it has a hand-picked signature glyph (NAV_SIGNATURE);
 * every other item keeps its own Lucide glyph, static but tinted when lit.
 */

import { useState, type CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowLeft, ChevronLeft, Home, type LucideIcon } from 'lucide-react'
import { AnimatedIcon, type IconName } from '@edforge/ui/motion'
import { SIDEBAR_NAV_ICON_SIZE } from '../../config/ui-constants'
import { useNavItemLabel, useShellNav } from '../../hooks/useShellNav'
import { useBadgeWords, useNavBadges } from '../../hooks/useNavBadges'
import type { NavItem, NavItemGroup } from '../../config/sidebar-modules'
import { useTranslation } from '@edforge/i18n'
import { cn } from '../../lib/utils'

// ============================================================================
// SIGNATURE MAPPING — nav-item id → animated-glyph name
// EXPLICIT and conservative: only items whose signature glyph is a clean match
// for the manifest's icon are listed. Unlisted items keep their original Lucide
// glyph (static). The accent hue per glyph lives in the motion registry.
// ============================================================================

const NAV_SIGNATURE: Record<string, IconName> = {
  // the persona places
  home: 'home',
  academics: 'academics',
  people: 'people',
  finance: 'finance',
  settings: 'settings',
  // module overviews (GalleryVerticalEnd)
  'academics-home': 'overview',
  'finance-home': 'overview',
  'people-home': 'overview',
  // people-shaped sub-items (UsersRound)
  students: 'people',
  'staff-directory': 'people',
  'student-accounts': 'people',
  // grades (GraduationCap ≈ academics mortarboard)
  'my-grades': 'academics',
  'children-grades': 'academics',
  // attendance (calendar + check)
  'my-attendance': 'attendance',
  'children-attendance': 'attendance',
  // settings sub-nav
  'my-account': 'account',
  preferences: 'preferences',
  security: 'security',
  'workspace-settings': 'workspace',
  organization: 'organization',
  'audit-trail': 'auditlog',
  'auth-debug': 'authdebug',
}

// One tint for every nav state (#711 HIG Color): icons stay monochrome and the
// active item answers in the brand tint; only destructive items turn red.
const TINT_VARS = {
  '--accent': 'rgb(var(--tint))',
  '--accent-soft': 'rgb(var(--tint-soft))',
  '--accent-ink': 'rgb(var(--tint-ink))',
} as CSSProperties

const DANGER_VARS = {
  '--accent': 'var(--color-danger)',
  '--accent-soft': 'rgb(var(--state-danger-bg))',
  '--accent-ink': 'rgb(var(--state-danger-fg))',
} as CSSProperties

const ROW = 'relative mx-2 my-px flex h-11 items-center gap-3 rounded-3xl pl-[7px] pr-[14px]'

// ============================================================================
// NAV ITEM LINK — Pill Pattern
// ============================================================================

function NavIcon({ icon, sigName }: { icon: LucideIcon; sigName?: IconName }) {
  return (
    <div className="relative flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px]">
      {/* Accent is owned by the .ef-motion ancestor (<a>), so applyAccent={false}. */}
      <AnimatedIcon name={sigName} icon={icon} size={SIDEBAR_NAV_ICON_SIZE} strokeWidth={1.75} applyAccent={false} />
    </div>
  )
}

function NavItemLink({ item, isActive, index, badge }: { item: NavItem; isActive: boolean; index: number; badge?: number }) {
  const labelOf = useNavItemLabel()
  const words = useBadgeWords()
  const [isHovered, setIsHovered] = useState(false)
  const isDanger = item.variant === 'danger'
  const label = labelOf(item)

  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.03, type: 'spring', stiffness: 400, damping: 25 }}
    >
      <Link
        to={item.href || '#'}
        aria-label={badge ? words.label(label, badge) : label}
        aria-current={isActive ? 'page' : undefined}
        // The sidebar picks its lit item itself (useShellNav); exact keeps the router from marking a parent too.
        activeOptions={{ exact: true }}
        data-sidebar-item={item.id}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        // ef-motion = the CSS trigger contract; --accent drives icon, glow, pill, label.
        className={cn('ef-motion relative block', isActive && 'is-active')}
        style={isDanger ? DANGER_VARS : TINT_VARS}
      >
        <div className={ROW}>
          {isActive && !isDanger && (
            <motion.div
              layoutId="sidebar-nav-pill"
              // allow-presentation-style: active nav pill bg is accent-driven
              className="absolute inset-0 rounded-3xl"
              style={{ background: 'var(--accent-soft)' }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
          {isActive && isDanger && (
            // allow-presentation-style: active danger nav bg is accent-driven (color-mix)
            <div className="absolute inset-0 rounded-3xl" style={{ background: 'color-mix(in oklch, var(--accent) 12%, transparent)' }} />
          )}
          {!isActive && isHovered && <div className="absolute inset-0 rounded-3xl bg-[var(--shell-ni-hover)] transition-colors duration-150" />}

          <NavIcon icon={item.icon} sigName={NAV_SIGNATURE[item.id]} />

          <span
            className={cn(
              'relative z-10 overflow-hidden whitespace-nowrap text-sm',
              isActive && isDanger && 'font-semibold text-[rgb(var(--state-danger-fg))]',
              !isActive && !isDanger && 'font-normal',
              !isActive && isDanger && 'font-normal text-[rgb(var(--state-danger-fg))]',
            )}
            // allow-presentation-style: active nav label color is accent-driven
            style={{
              color: isActive && !isDanger ? 'var(--accent-ink)' : !isActive && !isDanger ? 'var(--shell-text-2)' : undefined,
              fontWeight: isActive && !isDanger ? 600 : undefined,
            }}
          >
            {label}
          </span>
          {badge ? (
            <span
              aria-hidden="true"
              data-sidebar-badge=""
              className="relative z-10 ms-auto h-5 min-w-5 flex-none rounded-full bg-[rgb(var(--badge-bg))] px-1.5 text-center text-2xs font-bold leading-5 tabular-nums text-[rgb(var(--text-on-accent))]"
            >
              {words.figure(badge)}
            </span>
          ) : null}
        </div>
      </Link>
    </motion.div>
  )
}

// ============================================================================
// NAV GROUP
// ============================================================================

function NavGroup({ group, activeItemId, startIndex, first, badges }: { group: NavItemGroup; activeItemId: string | null; startIndex: number; first: boolean; badges: ReadonlyMap<string, number> }) {
  const { t: tNav } = useTranslation('nav')
  const heading = group.label ? tNav(`group.${group.id}`, { defaultValue: group.label }) : null

  return (
    <div className="space-y-0.5" role={heading ? 'group' : undefined} aria-label={heading ?? undefined}>
      {group.separated && !first && <div aria-hidden="true" className="mx-3 my-2 border-b border-[var(--shell-divider)]" />}
      {heading && <p className="px-5 pb-1.5 pt-4 text-3xs font-medium text-[var(--shell-sec-lbl)]">{heading}</p>}
      {group.items.map((item, idx) => (
        <NavItemLink key={item.id} item={item} isActive={activeItemId === item.id} index={startIndex + idx} badge={badges.get(item.id)} />
      ))}
    </div>
  )
}

// ============================================================================
// THE HEAD OF LEVEL 2: "‹ Today" and the module's name
// ============================================================================

function BackToToday() {
  const { t } = useTranslation('nav')
  return (
    <Link
      to="/home"
      aria-label={t('backToToday')}
      className="mx-2 flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm text-[var(--shell-text-3)] no-underline hover:bg-[var(--shell-ni-hover)] hover:text-[var(--shell-text-1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]"
    >
      <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
      {t('phoneTabs.today')}
    </Link>
  )
}

/** Students, parents, no school: Home (or back to it) above their portal's places, as before P-4. */
function PortalHome({ back, active }: { back: boolean; active: boolean }) {
  const { t } = useTranslation('nav')
  const label = t('home')
  return (
    <div className="mb-1">
      <Link to="/home" aria-label={label} aria-current={active ? 'page' : undefined} className={cn('ef-motion relative block', active && 'is-active')} style={TINT_VARS}>
        <div className={ROW}>
          {active && <motion.div layoutId="sidebar-nav-pill" className="absolute inset-0 rounded-3xl bg-[var(--accent-soft)]" />}
          <NavIcon icon={back ? ArrowLeft : Home} sigName={back ? undefined : 'home'} />
          <span
            className="relative z-10 whitespace-nowrap text-sm"
            // allow-presentation-style: active nav label color is accent-driven
            style={{ color: active ? 'var(--accent-ink)' : back ? 'var(--shell-text-3)' : 'var(--shell-text-2)', fontWeight: active ? 600 : 400 }}
          >
            {label}
          </span>
        </div>
      </Link>
      <div className="mx-3 mt-1 border-b border-[var(--shell-divider)]" />
    </div>
  )
}

// ============================================================================
// MAIN SIDEBAR COMPONENT
// ============================================================================

export function Sidebar() {
  const { t } = useTranslation('nav')
  const nav = useShellNav()
  const badges = useNavBadges(nav)
  const portal = nav.persona === null
  let itemIndex = 0

  return (
    <aside
      className="fixed bottom-0 left-0 top-0 z-40 flex w-[var(--shell-sidebar-w)] flex-col overflow-hidden bg-[var(--shell-page-bg)]"
      style={{ transition: 'background 0.3s' }}
      aria-label="Main navigation"
      data-shell-sidebar=""
    >
      {/* Spacer: the nav starts below the top bar. */}
      <div className="h-[var(--shell-topbar-h)] flex-shrink-0" aria-hidden="true" />

      <nav
        className="flex-1 overflow-y-auto overflow-x-hidden py-1"
        style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--shell-scroll-thumb) transparent' }}
        aria-label="Sidebar navigation"
      >
        <motion.div key={`${nav.kind}:${nav.moduleId}`} initial={false} animate={{ opacity: 1, x: 0 }} className="space-y-1">
          {portal && <PortalHome back={nav.back} active={!nav.back && nav.activeId === null} />}
          {!portal && nav.back && (
            <div className="mb-1">
              <BackToToday />
              <h2 className="m-0 px-5 pb-1 pt-2 text-phone-subhead font-semibold text-[var(--shell-text-1)]">{t(`module.${nav.moduleId}`)}</h2>
            </div>
          )}

          {nav.groups.map((group, index) => {
            const start = itemIndex
            itemIndex += group.items.length
            return <NavGroup key={group.id} group={group} activeItemId={nav.activeId} startIndex={start} first={index === 0} badges={badges} />
          })}
        </motion.div>
      </nav>
    </aside>
  )
}
