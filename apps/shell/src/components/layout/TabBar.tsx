/**
 * Phone tab bar (#711 PR-3) — the one navigation bar on phones.
 *
 * `bar` (portrait): bottom bar above the home indicator, icon over label.
 * `inline` (landscape): the same tabs inside the 44px top bar, icon beside label.
 * Staff see their persona's 3–4 places (#717 §10.3: Teacher, Principal,
 * Organization admin, Accountant; no Settings tab); students and parents keep
 * their portal module's tabs. The portrait bar ends with Account, the person's
 * avatar, which opens the account sheet (#752 UI-24: phones have no top bar). Every tab
 * passes the sidebar's own ABAC filter, so a role never sees a tab it could
 * not open. Pressing a module tab fetches that module's remote (idle
 * preloading is off on phones, #711 §9).
 */
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Home, MoreHorizontal } from 'lucide-react'
import { Avatar, Sheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { usePathname } from '../../hooks/useSidebarModule'
import { getHomeModuleForSchoolRole, getModuleConfig } from '../../config/sidebar-modules'
import { MAX_TABS, deriveTabs, matchActiveTab, remoteForPath, type TabItem } from '../../lib/tab-bar'
import { personaTabGroup, phonePersona } from '../../lib/phone-persona'
import { preloadAppModule } from '../../lib/app-modules'
import { cn } from '../../lib/utils'
import { PhoneAccountSheet } from './PhoneAccountSheet'

function preloadFor(href: string) {
  const remote = remoteForPath(href)
  if (remote) preloadAppModule(remote)
}

function useTabLayout(slots: number) {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const role = user && activeSchoolId ? user.assignments[activeSchoolId] ?? null : null
  const persona = phonePersona(user, activeSchoolId)
  const groups = useSecureNavGroups(persona ? [personaTabGroup(persona)] : getModuleConfig(getHomeModuleForSchoolRole(role)).groups)
  if (persona) {
    const tabs: TabItem[] = groups
      .flatMap((g) => g.items)
      .filter((item) => item.href)
      .map((item) => ({ id: item.id, href: item.href!, icon: item.icon, label: t(`phoneTabs.${item.label}`) }))
    return { tabs, more: [], layout: { tabs, more: [] } }
  }
  const label = (item: TabItem): TabItem => ({ ...item, label: t(`sidebar.${item.id}`, { defaultValue: item.label }) })
  const layout = deriveTabs({ id: 'home', label: t('home'), href: '/home', icon: Home }, groups, slots)
  return { tabs: layout.tabs.map(label), more: layout.more.map(label), layout }
}

export function TabBar({ layout: variant }: { layout: 'bar' | 'inline' }) {
  const { t } = useTranslation('nav')
  const pathname = usePathname()
  const inline = variant === 'inline'
  const { tabs, more, layout } = useTabLayout(inline ? MAX_TABS : MAX_TABS - 1)
  const [moreOpen, setMoreOpen] = useState(false)
  const active = matchActiveTab(pathname, layout)

  const itemClass = (isActive: boolean) =>
    cn(
      'flex min-w-0 items-center justify-center no-underline transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]',
      inline
        ? 'h-11 flex-1 gap-1.5 rounded-lg px-2 text-xs font-medium'
        : 'min-h-13 flex-1 flex-col gap-0.5 px-1 pt-1.5 pb-1 text-2xs font-medium',
      isActive
        ? inline
          ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
          : 'text-[rgb(var(--tint))]'
        : 'text-[rgb(var(--text-secondary))]',
    )
  const iconClass = inline ? 'h-4.5 w-4.5 flex-none' : 'h-6 w-6 flex-none'

  return (
    <nav
      aria-label={t('tabBar.label')}
      className={cn(
        inline
          ? 'flex min-w-0 flex-1 items-center gap-0.5'
          : 'flex flex-none border-t border-[var(--shell-divider)] bg-[var(--shell-page-bg)] pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]',
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const isActive = active === tab.id
        return (
          <Link
            key={tab.id}
            to={tab.href}
            aria-current={isActive ? 'page' : undefined}
            onPointerDown={() => preloadFor(tab.href)}
            onFocus={() => preloadFor(tab.href)}
            className={itemClass(isActive)}
          >
            <Icon className={iconClass} aria-hidden="true" strokeWidth={isActive ? 2.25 : 1.75} />
            <span className="max-w-full truncate">{tab.label}</span>
          </Link>
        )
      })}
      {more.length > 0 && (
        <>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-current={active === 'more' ? 'page' : undefined}
            onClick={() => setMoreOpen(true)}
            className={itemClass(active === 'more')}
          >
            <MoreHorizontal className={iconClass} aria-hidden="true" />
            <span className="max-w-full truncate">{t('tabBar.more')}</span>
          </button>
          <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('tabBar.more')} padded={false}>
            <ul className="pb-2">
              {more.map((item) => {
                const Icon = item.icon
                const isHere = pathname === item.href.split('?')[0] || pathname.startsWith(`${item.href.split('?')[0]}/`)
                return (
                  <li key={item.id}>
                    <Link
                      to={item.href}
                      aria-current={isHere ? 'page' : undefined}
                      onPointerDown={() => preloadFor(item.href)}
                      onClick={() => setMoreOpen(false)}
                      className="flex min-h-12 items-center gap-3 px-4 text-sm text-[rgb(var(--text-primary))] no-underline hover:bg-[rgb(var(--background-primary))]"
                    >
                      <Icon className="h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {isHere && <Check className="h-4.5 w-4.5 text-[rgb(var(--tint-ink))]" aria-hidden="true" />}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Sheet>
        </>
      )}
      {!inline && <AccountTab className={itemClass(false)} />}
    </nav>
  )
}

/** The dock's last tab: the person's avatar, opening the account sheet (settings, school, sign out). */
function AccountTab({ className }: { className: string }) {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const avatarSrc = useCurrentUserAvatar()
  const [open, setOpen] = useState(false)
  if (!user) return null
  const label = t('userMenu.label', { name: user.displayName || user.name })
  return (
    <>
      <button type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className={className}>
        <span aria-hidden="true" className="grid h-6 w-6 flex-none place-items-center overflow-hidden rounded-full">
          <Avatar name={user.name} src={avatarSrc} size="xs" shape="circle" />
        </span>
        <span aria-hidden="true" className="max-w-full truncate">{t('tabBar.account')}</span>
      </button>
      <PhoneAccountSheet open={open} onClose={() => setOpen(false)} label={label} />
    </>
  )
}
