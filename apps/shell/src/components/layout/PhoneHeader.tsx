/**
 * Phone chrome at the top of a page (#711 PR-3, #717 §10.3, plan §1.3).
 *
 * Portrait: no fixed bar (#752 UI-24). AppShell renders this at the top of the
 * scrolling page, so it scrolls away. A module shows its section title menu; a
 * Settings page shows "‹ Settings". The account circle is in the dock.
 * A page that declares `chrome: 'root'` gets the root header instead: its
 * large title alone (the section menu on a module's section root), with
 * nothing above or beside it (#756 §5). Home is a root screen titled "Today"
 * from the first frame, with no date line and no school switcher (SH-2).
 * Landscape: one 44px bar that also carries the tabs inline, so the chrome
 * stays near 11% of a 400px-tall screen with 44px targets. A root page's one
 * trailing action sits in `[data-phone-bar-slot="trailing"]`. A pushed page
 * keeps only the tabs there, since it draws its own bar.
 */
import { useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, ChevronDown, ChevronLeft } from 'lucide-react'
import { COMPACT_BAR_THRESHOLD, CompactBar, Sheet, cn, useScrolledPast } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { setPhoneChromeSlot, type PhoneChrome } from '@edforge/config/phone-chrome'
import { useSidebarModule, useActiveNavItem, usePathname } from '../../hooks/useSidebarModule'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { UserMenu } from './UserMenu'
import { TabBar } from './TabBar'
import { TodayHeader } from './TodayHeader'
import { COMPACT_TITLE_BOX } from './phone-title'

/** The module's sections behind its title, or null where there is no section menu. */
function useSections() {
  const { t } = useTranslation('nav')
  const { moduleId, config, isSubModule } = useSidebarModule()
  const activeId = useActiveNavItem()
  const groups = useSecureNavGroups(config.groups)
  // Settings navigates by its own root list (#711 HIG Settings), not a title menu.
  if (!isSubModule || moduleId === 'settings' || groups.length === 0) return null
  const moduleTitle = t(`module.${moduleId}`, { defaultValue: config.title })
  const active = groups.flatMap((g) => g.items).find((i) => i.id === activeId)
  const section = active ? t(`sidebar.${active.id}`, { defaultValue: active.label }) : moduleTitle
  return { groups, activeId, moduleTitle, section }
}

type Sections = NonNullable<ReturnType<typeof useSections>>

function SectionSheet({ sections, open, onClose }: { sections: Sections; open: boolean; onClose: () => void }) {
  const { t } = useTranslation('nav')
  const { groups, activeId, moduleTitle } = sections
  return (
    <Sheet open={open} onClose={onClose} title={moduleTitle} padded={false}>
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
                      onClick={onClose}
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
  )
}

/** A module's sections, behind its title: the phone's way into Academics, Finance, People, Settings pages. */
function SectionMenu({ compact }: { compact: boolean }) {
  const { t } = useTranslation('nav')
  const sections = useSections()
  const [open, setOpen] = useState(false)
  if (!sections) return null
  const { moduleTitle, section } = sections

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
      <SectionSheet sections={sections} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** A root page's title, its h1. On a module's section root it opens the section sheet. Long names wrap in portrait. */
function RootTitle({ title, compact }: { title: string; compact: boolean }) {
  const { t } = useTranslation('nav')
  const sections = useSections()
  const [open, setOpen] = useState(false)
  // The lean large title of every root screen (#756 §3.2): 28 / 34, 700, −0.02em.
  const text = compact
    ? 'truncate text-base font-semibold'
    : 'text-phone-title1 font-bold leading-8.5 tracking-[-0.02em] break-words'

  if (!sections) {
    return <h1 className={cn('m-0 min-w-0 text-[rgb(var(--text-primary))]', text)}>{title}</h1>
  }
  return (
    <h1 aria-label={title} className="m-0 min-w-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t('sections.open', { module: sections.moduleTitle, section: title })}
        onClick={() => setOpen(true)}
        className={cn(
          '-ms-1 flex min-h-11 max-w-full items-center gap-1 rounded-lg px-1 text-start text-[rgb(var(--text-primary))] hover:bg-[var(--shell-ni-hover)]',
          text,
        )}
      >
        <span className={cn('min-w-0', compact && 'truncate')}>{title}</span>
        <ChevronDown className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      </button>
      <SectionSheet sections={sections} open={open} onClose={() => setOpen(false)} />
    </h1>
  )
}

/** Landscape: where a root page's one trailing action is portalled (MobilePageFrame `trailing`). */
function TrailingSlot() {
  return <span ref={setPhoneChromeSlot} data-phone-bar-slot="trailing" className="flex flex-none items-center empty:hidden" />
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

export function PhoneHeader({ landscape, showTabs, chrome }: { landscape: boolean; showTabs: boolean; chrome: PhoneChrome | null }) {
  const { t } = useTranslation('nav')
  const { moduleId } = useSidebarModule()
  const pathname = usePathname().replace(/\/+$/, '')
  const onSettingsPage = moduleId === 'settings' && pathname !== '/settings'
  const onHome = pathname === '/home'
  const sections = useSections()
  const bar = cn(
    'flex flex-none items-center gap-1 bg-[var(--shell-page-bg)] pt-[var(--safe-top)] pl-[max(0.5rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))]',
    landscape ? 'h-[calc(44px+var(--safe-top))]' : 'h-[calc(52px+var(--safe-top))]',
  )

  if (onHome && !chrome && landscape) {
    return <TodayHeader showTabs={showTabs} headerLabel={t('globalHeader')} />
  }

  if (chrome?.chrome === 'pushed') {
    return (
      <header aria-label={t('globalHeader')} className={bar}>
        <TabBar layout="inline" />
      </header>
    )
  }

  // Today upright is a root screen before its page has published its chrome too.
  const rootTitle = chrome?.chrome === 'root' ? chrome.title : onHome && !chrome ? t('phoneTabs.today') : null
  if (rootTitle !== null) {
    if (landscape) {
      return (
        <header aria-label={t('globalHeader')} className={cn(bar, 'pl-[max(1rem,var(--safe-left))]')}>
          <div className={COMPACT_TITLE_BOX}>
            <RootTitle title={rootTitle} compact />
          </div>
          {showTabs ? <TabBar layout="inline" /> : <span className="flex-1" />}
          <TrailingSlot />
          <UserMenu variant="sheet" />
        </header>
      )
    }
    // Nothing above or beside the title (#756 §5): no caption, no trailing button; the compact bar floats over it.
    return (
      <header
        aria-label={t('globalHeader')}
        className="flex flex-none items-end gap-1 bg-[var(--shell-page-bg)] pb-2 pt-[calc(var(--safe-top)+0.25rem)] pl-[max(1rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))]"
      >
        <div className="flex min-w-0 flex-1 flex-col">
          <RootTitle title={rootTitle} compact={false} />
        </div>
      </header>
    )
  }

  if (!landscape && !onSettingsPage && !sections) return null

  return (
    <header aria-label={t('globalHeader')} className={bar}>
      {onSettingsPage ? <BackToSettings /> : !landscape && <span aria-hidden="true" className="w-11 flex-none" />}
      <div className={landscape ? COMPACT_TITLE_BOX : 'flex min-w-0 flex-1 items-center justify-center'}>
        <SectionMenu compact={landscape} />
      </div>
      {landscape && (showTabs ? <TabBar layout="inline" /> : <span className="flex-1" />)}
      {landscape ? <UserMenu variant="sheet" /> : <span aria-hidden="true" className="w-11 flex-none" />}
    </header>
  )
}

/**
 * The glass compact bar over a root screen and Today (#756 §5, board D3): the
 * first thing in the scrolling pane, floating over the large title. It fills
 * with glass and shows the title once the pane scrolls past 28, and drops its
 * hairline when the page's list toolbar is stuck under it (L4). Pushed pages
 * and pages that draw their own title bring their own bar.
 */
export function PhoneCompactBar({ chrome }: { chrome: PhoneChrome | null }) {
  const { t } = useTranslation('nav')
  const onHome = usePathname().replace(/\/+$/, '') === '/home'
  const top = useRef<HTMLSpanElement>(null)
  const title = chrome?.chrome === 'root' ? chrome.title : onHome && !chrome ? t('phoneTabs.today') : null
  const collapsed = useScrolledPast(top, COMPACT_BAR_THRESHOLD, 'container', title !== null)
  return (
    <>
      <span ref={top} aria-hidden="true" className="block h-0" />
      {title !== null && <CompactBar title={title} collapsed={collapsed} overlay hairline={!chrome?.accessory} />}
    </>
  )
}
