/**
 * Phone chrome above the content (#711 PR-3).
 *
 * Portrait: a 52px app bar — school (opens the School sheet), the section
 * title menu in modules, the avatar (opens the Account sheet). On Home the
 * greeting is a large title at the top of the content that collapses into the
 * bar once it scrolls away.
 * Landscape: one 44px bar that also carries the tabs inline, so the chrome
 * stays near 11% of a 400px-tall screen with 44px targets.
 */
import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronDown, ChevronLeft } from 'lucide-react'
import { Sheet } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { useSidebarModule, useActiveNavItem, usePathname } from '../../hooks/useSidebarModule'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { cn } from '../../lib/utils'
import { SchoolSwitcher } from './SchoolSwitcher'
import { UserMenu } from './UserMenu'
import { TabBar } from './TabBar'
import { useHomeGreeting } from '../../hooks/useHomeGreeting'

/** A module's sections, behind its title: the phone's way into Academics, Finance, People, Settings pages. */
function SectionMenu({ compact }: { compact: boolean }) {
  const { t } = useTranslation('nav')
  const { moduleId, config, isSubModule } = useSidebarModule()
  const activeId = useActiveNavItem()
  const groups = useSecureNavGroups(config.groups)
  const [open, setOpen] = useState(false)

  // Settings navigates by its own root list (#711 HIG Settings), not a title menu.
  if (!isSubModule || moduleId === 'settings' || groups.length === 0) return null
  const moduleTitle = t(`module.${moduleId}`, { defaultValue: config.title })
  const active = groups.flatMap((g) => g.items).find((i) => i.id === activeId)
  const section = active ? t(`sidebar.${active.id}`, { defaultValue: active.label }) : moduleTitle

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t('sections.open', { module: moduleTitle, section })}
        onClick={() => setOpen(true)}
        className={cn(
          'flex h-11 min-w-0 items-center gap-1 rounded-lg px-2 font-semibold text-[rgb(var(--text-primary))] hover:bg-[var(--shell-ni-hover)]',
          compact ? 'max-w-40 text-sm' : 'text-base',
        )}
      >
        <span className="truncate">{section}</span>
        <ChevronDown className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={moduleTitle} padded={false}>
        <div className="pb-2">
          {groups.map((group) => (
            <section key={group.id} aria-label={group.label ? t(`group.${group.id}`, { defaultValue: group.label }) : undefined}>
              {group.label && (
                <h3 className="px-4 pb-1 pt-3 text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                  {t(`group.${group.id}`, { defaultValue: group.label })}
                </h3>
              )}
              <ul>
                {group.items.map((item) => {
                  const Icon = item.icon
                  const isActive = item.id === activeId
                  return (
                    <li key={item.id}>
                      <Link
                        to={item.href ?? '/home'}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setOpen(false)}
                        className={cn(
                          'flex min-h-12 items-center gap-3 px-4 text-sm no-underline hover:bg-[rgb(var(--background-primary))]',
                          item.variant === 'danger' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]',
                        )}
                      >
                        <Icon className="h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
                        <span className={cn('flex-1 truncate', isActive && 'font-semibold text-[rgb(var(--tint-ink))]')}>
                          {t(`sidebar.${item.id}`, { defaultValue: item.label })}
                        </span>
                        {isActive && <Check className="h-4.5 w-4.5 flex-none text-[rgb(var(--tint-ink))]" aria-hidden="true" />}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </Sheet>
    </>
  )
}

/** Home's large title: rendered first inside #main-content, so it scrolls away like a native large title. */
export function HomeLargeTitle({ onHiddenChange }: { onHiddenChange: (hidden: boolean) => void }) {
  const { greeting, date } = useHomeGreeting()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => onHiddenChange(!entry.isIntersecting), { threshold: 0 })
    observer.observe(el)
    return () => {
      observer.disconnect()
      onHiddenChange(false)
    }
  }, [onHiddenChange])

  return (
    <div ref={ref} className="px-4 pb-2 pt-3">
      <h1 className="text-3xl font-bold leading-tight tracking-tight text-[rgb(var(--text-primary))]">{greeting}</h1>
      <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{date}</p>
    </div>
  )
}

/** "‹ Settings" on a Settings page: the way back to the Settings list. */
function BackToSettings() {
  const { t } = useTranslation('settings')
  return (
    <Link
      to="/settings"
      aria-label={t('root.backLabel')}
      className="flex h-11 min-w-11 flex-none items-center gap-0.5 rounded-lg pl-1 pr-2 text-base font-medium text-[rgb(var(--tint))] no-underline hover:bg-[var(--shell-ni-hover)]"
    >
      <ChevronLeft className="h-6 w-6" aria-hidden="true" />
      {t('root.back')}
    </Link>
  )
}

export function PhoneHeader({ landscape, smallTitle }: { landscape: boolean; smallTitle?: string }) {
  const { t } = useTranslation('nav')
  const { moduleId } = useSidebarModule()
  const pathname = usePathname()
  const onSettingsPage = moduleId === 'settings' && pathname.replace(/\/$/, '') !== '/settings'

  return (
    <header
      aria-label={t('globalHeader')}
      className={cn(
        'flex flex-none items-center gap-1 bg-[var(--shell-page-bg)] pt-[var(--safe-top)] pl-[max(0.5rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))]',
        landscape ? 'h-[calc(44px+var(--safe-top))]' : 'h-[calc(52px+var(--safe-top))]',
      )}
    >
      {onSettingsPage ? <BackToSettings /> : <SchoolSwitcher variant="sheet" compact={landscape} />}
      <div className={cn('flex min-w-0 items-center', landscape ? 'flex-none' : 'flex-1 justify-center')}>
        <SectionMenu compact={landscape} />
        {smallTitle && <span className="truncate px-2 text-base font-semibold text-[rgb(var(--text-primary))]">{smallTitle}</span>}
      </div>
      {landscape && <TabBar layout="inline" />}
      <UserMenu variant="sheet" />
    </header>
  )
}
