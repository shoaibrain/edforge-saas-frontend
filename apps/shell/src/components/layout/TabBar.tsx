/**
 * Phone tabs (#711 PR-3, #756 §4).
 *
 * `bar` (portrait): the floating glass dock (PhoneDock), whose places follow
 * the route, the module and the persona.
 * `inline` (landscape): the persona's tabs inside the 44px top bar, icon
 * beside label (§6.8: landscape is unchanged). Staff see their persona's 3–4
 * places (#717 §10.3); students and parents keep their portal module's tabs,
 * with "More" when they do not fit. Every tab passes the sidebar's own ABAC
 * filter, so a role never sees a tab it could not open. Pressing a module tab
 * fetches that module's remote (idle preloading is off on phones, #711 §9).
 */
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, MoreHorizontal } from 'lucide-react'
import { Sheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { usePathname } from '../../hooks/useSidebarModule'
import { preloadFor, useTabLayout } from '../../hooks/useTabLayout'
import { MAX_TABS, matchActiveTab } from '../../lib/tab-bar'
import { cn } from '../../lib/utils'
import { PhoneDock } from './PhoneDock'

export function TabBar({ layout }: { layout: 'bar' | 'inline' }) {
  return layout === 'bar' ? <PhoneDock /> : <InlineTabs />
}

function InlineTabs() {
  const { t } = useTranslation('nav')
  const pathname = usePathname()
  const { tabs, more, layout } = useTabLayout(MAX_TABS)
  const [moreOpen, setMoreOpen] = useState(false)
  const active = matchActiveTab(pathname, layout)

  const itemClass = (isActive: boolean) =>
    cn(
      'flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium no-underline transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]',
      isActive ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-secondary))]',
    )
  const iconClass = 'h-4.5 w-4.5 flex-none'

  return (
    <nav aria-label={t('tabBar.label')} className="flex min-w-0 flex-1 items-center gap-0.5">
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
    </nav>
  )
}
