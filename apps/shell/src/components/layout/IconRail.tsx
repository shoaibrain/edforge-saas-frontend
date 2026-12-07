/**
 * The tablet's 68 px icon rail (768–1023 px, P-4 screens 1, 2 and 9): the
 * same places as the desktop sidebar and the phone dock, drawn as icons.
 *
 * - Level 1: the persona's places, then Calendar and Settings below a rule.
 * - Level 2 (admin, principal inside a module; Settings): a back chevron to
 *   Today on top, then the module's places, its Setup group below a rule.
 *
 * Every target is 48 px (≥ 44, §9); the name shows as a tooltip and is the
 * link's accessible name. The lit item has the tint's soft fill.
 */
import { Fragment } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'
import { Tooltip } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { NavItem } from '../../config/sidebar-modules'
import { useNavItemLabel, useShellNav } from '../../hooks/useShellNav'
import { useBadgeWords, useNavBadges } from '../../hooks/useNavBadges'
import { cn } from '../../lib/utils'

const TARGET = cn(
  'relative grid h-12 w-12 place-items-center rounded-xl no-underline transition-colors duration-150',
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]',
)

function RailItem({ item, active, badge }: { item: NavItem; active: boolean; badge?: number }) {
  const labelOf = useNavItemLabel()
  const words = useBadgeWords()
  const label = labelOf(item)
  const Icon = item.icon
  return (
    <Tooltip content={label} side="right" sideOffset={10} className="block">
      <Link
        to={item.href ?? '#'}
        aria-label={badge ? words.label(label, badge) : label}
        aria-current={active ? 'page' : undefined}
        // The rail picks its lit item itself (useShellNav); exact keeps the router from marking a parent too.
        activeOptions={{ exact: true }}
        data-rail-item={item.id}
        className={cn(
          TARGET,
          active
            ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
            : 'text-[var(--shell-text-2)] hover:bg-[var(--shell-ni-hover)]',
        )}
      >
        <span className="relative flex">
          <Icon aria-hidden="true" className="h-6 w-6" strokeWidth={active ? 2.2 : 1.75} />
          {badge ? (
            <span
              aria-hidden="true"
              data-rail-badge=""
              className="absolute -right-2.5 -top-1.75 h-4.5 min-w-4.5 rounded-full px-1.25 text-center text-2xs font-bold leading-4.5 tabular-nums text-[rgb(var(--text-on-accent))] bg-[rgb(var(--badge-bg))] ring-2 ring-[var(--shell-page-bg)]"
            >
              {words.figure(badge)}
            </span>
          ) : null}
        </span>
      </Link>
    </Tooltip>
  )
}

const Rule = () => <li aria-hidden="true" className="my-1.5 h-px w-8 bg-[var(--shell-divider)]" />

export function IconRail() {
  const { t } = useTranslation('nav')
  const nav = useShellNav()
  const badges = useNavBadges(nav)

  return (
    <aside
      className="fixed bottom-0 left-0 top-0 z-40 flex w-[var(--shell-sidebar-w-collapsed)] flex-col bg-[var(--shell-page-bg)]"
      aria-label="Main navigation"
      data-shell-rail=""
    >
      {/* Spacer: the nav starts below the top bar. */}
      <div className="h-[var(--shell-topbar-h)] flex-none" aria-hidden="true" />
      <nav aria-label="Sidebar navigation" className="flex-1 overflow-y-auto overflow-x-hidden py-1 [scrollbar-width:none]">
        <ul className="m-0 flex list-none flex-col items-center gap-1 p-0">
          {nav.back && (
            <>
              <li>
                <Tooltip content={t('backToToday')} side="right" sideOffset={10} className="block">
                  <Link to="/home" aria-label={t('backToToday')} className={cn(TARGET, 'text-[var(--shell-text-3)] hover:bg-[var(--shell-ni-hover)]')}>
                    <ChevronLeft aria-hidden="true" className="h-6 w-6" strokeWidth={2} />
                  </Link>
                </Tooltip>
              </li>
              <Rule />
            </>
          )}
          {nav.groups.map((group, index) => (
            <Fragment key={group.id}>
              {/* A group with a heading on the sidebar (Setup, Also in Finance) or a rule sits below one here. */}
              {index > 0 && (group.separated || group.label) && <Rule />}
              {group.items.map((item) => (
                <li key={item.id}>
                  <RailItem item={item} active={nav.activeId === item.id} badge={badges.get(item.id)} />
                </li>
              ))}
            </Fragment>
          ))}
        </ul>
      </nav>
    </aside>
  )
}
