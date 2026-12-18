/**
 * The one top bar (FS-7; kit `phoneBar()`, `ipadHead()`, `topbar()`). It
 * replaces the phone header, the compact bar, Today's landscape header and
 * the wide header. Every bar is clear at rest, with a scroll edge that rises
 * as content passes under it, and takes the screen's name once the large
 * title has scrolled under it (the shell's scroll owner, FS-5).
 *
 * - Phone, upright, root screen: an empty 52px bar (in a module, you end it:
 *   the 36px avatar, DK-10), then the large title (Anek 30 / 36) and, with
 *   several schools, the school's name to switch. No search: search lives in
 *   the dock (DK-13). A pushed screen's page draws its own bar
 *   (MobilePageFrame), "‹ Previous screen" from the first frame. The
 *   screen's own actions (`usePageActions`: Admit, Select) sit at the bar's
 *   end, before you (kit `.pact`).
 * - Phone on its side: one 44px bar with the tabs inline (§6.8).
 * - Tablet in the hand (iPad): the head takes no room at rest; once the title
 *   is under it, it carries the title (and the school's name with several
 *   schools) in its middle and the screen's actions on the right, inert
 *   until then (kit `.ih-act`). A screen that leaves its actions to the head
 *   (`ipadAtRest`, kit `ipadAction`) gets a head that holds them at rest.
 * - Desktop and a tablet with a pointer: the sidebar toggle (⌘\), the trail
 *   (or the title once scrolled, when there is no trail), then the search
 *   field (FS-17). It carries no page actions: those stay in the page head.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, ChevronDown, ChevronLeft, ChevronRight, PanelLeft, Search } from 'lucide-react'
import { Avatar, BackPill, BarActionButtons, Sheet, TopBar as PhoneBar, Tooltip, cn, type TopBarBack, usePublishedPageActions, useShellScroll, useShellScrollPart } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { setPhoneChromeSlot, type PhoneChrome } from '@edforge/config/phone-chrome'
import { openAccountSheet } from '@edforge/config/account-sheet'
import { openSearch } from '@edforge/config/search-channel'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useSidebarModule, useActiveNavItem, usePathname } from '../../hooks/useSidebarModule'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { phonePersona } from '../../lib/phone-persona'
import { hasModuleLevel, moduleOfPath } from '../../lib/persona-places'
import { placeAt, pushedFor } from '../../lib/phone-dock'
import { shortcutLabel } from '../../lib/sidebar-collapse'
import type { SchoolRecord } from '../../services/tenant.service'
import { useGoBack, useSearchAvailable } from './Dock'
import { Breadcrumbs } from './Breadcrumbs'
import { SchoolChoiceList } from './SchoolSwitcher'
import { AccountAvatarButton } from './AccountSheet'
import { InlineTabs } from './TabBar'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'

/** The title's box in the landscape bar: never under 7rem beside the inline tabs (L-05), never over 40%. */
const COMPACT_TITLE_BOX = 'flex min-w-28 max-w-[40%] flex-none items-center empty:hidden'

// ============================================================================
// What the bar names
// ============================================================================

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

/** A root screen's title: the page's (MobilePageFrame `chrome: 'root'`), or Today's before its page has published. */
function useRootTitle(chrome: PhoneChrome | null): string | null {
  const { t } = useTranslation('nav')
  const onHome = usePathname().replace(/\/+$/, '') === '/home'
  if (chrome?.chrome === 'root') return chrome.title
  return onHome && !chrome ? t('phoneTabs.today') : null
}

/** Inside a module, at its module level (admin, principal), you end the phone's top bar (DK-10). */
function useYouInBar(): boolean {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = phonePersona(user, schoolId)
  const pathname = usePathname()
  return hasModuleLevel(persona) && moduleOfPath(pathname) !== null
}

/** The heading the wide bars carry once it is under them: the page's first h1, read when it scrolls under. */
function usePageTitle(titled: boolean): string {
  const pathname = usePathname()
  const [title, setTitle] = useState('')
  useLayoutEffect(() => {
    if (!titled) return
    const h1 = document.getElementById('main-content')?.querySelector('h1')
    setTitle(h1?.getAttribute('aria-label') || h1?.textContent?.trim() || '')
  }, [titled, pathname])
  return titled ? title : ''
}

// ============================================================================
// Pieces
// ============================================================================

/** You, 36px, at the end of the phone's bar inside a module: opens your account sheet. */
function YouButton() {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const src = useCurrentUserAvatar()
  if (!user) return null
  const name = user.displayName || user.name
  return (
    <button
      type="button"
      data-bar-you=""
      aria-label={t('dock.you', { name })}
      aria-haspopup="dialog"
      onClick={openAccountSheet}
      className={cn('ef-press relative grid h-9 w-9 flex-none place-items-center rounded-full after:absolute after:-inset-1 after:content-[""]', FOCUS)}
    >
      <Avatar decorative name={name} src={src} className="h-9 w-9 text-xs ring-0" />
    </button>
  )
}

/** With several schools, the school's name under the large title opens the school list (kit `schoolLine`). */
function SchoolLine() {
  const { t } = useTranslation('dashboard')
  const { schools, activeSchool } = useSchoolChoices()
  const [open, setOpen] = useState(false)
  if (schools.length < 2 || !activeSchool) return null
  const shown = (activeSchool as SchoolRecord).shortName?.trim() || activeSchool.name
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t('phone.today.chooseSchool', { school: shown })}
        onClick={() => setOpen(true)}
        className={cn('-mt-0.5 inline-flex min-h-8 items-center gap-1 self-start border-0 bg-transparent p-0 text-phone-subhead leading-5 text-[rgb(var(--text-secondary))]', FOCUS)}
      >
        <span className="min-w-0 truncate">{shown}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 flex-none" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('phone.today.chooseTitle')} padded={false} closeOnBack>
        <SchoolChoiceList asMenu={false} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  )
}

/** A root screen's large title: it scrolls under the bar, which then carries it. */
function LargeTitle({ title }: { title: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useShellScrollPart('title', ref)
  return (
    <h1 ref={ref} className="ef-ltitle">
      {title}
    </h1>
  )
}

function SectionSheet({ sections, open, onClose }: { sections: Sections; open: boolean; onClose: () => void }) {
  const { t } = useTranslation('nav')
  const { groups, activeId, moduleTitle } = sections
  return (
    <Sheet open={open} onClose={onClose} title={moduleTitle} padded={false}>
      <div className="pb-2">
        {groups.map((group) => (
          <section key={group.id} aria-label={group.label ? t(`group.${group.id}`, { defaultValue: group.label }) : undefined}>
            {group.label && <h3 className="px-4 pb-1 pt-3 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t(`group.${group.id}`, { defaultValue: group.label })}</h3>}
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
                      <span className={cn('flex-1 truncate', isActive && 'font-semibold text-[rgb(var(--tint-ink))]')}>{t(`sidebar.${item.id}`, { defaultValue: item.label })}</span>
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

/** On its side: a module's sections behind its name in the 44px bar. */
function SectionMenu({ sections, label }: { sections: Sections; label?: string }) {
  const { t } = useTranslation('nav')
  const [open, setOpen] = useState(false)
  const shown = label ?? sections.section
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={t('sections.open', { module: sections.moduleTitle, section: shown })}
        onClick={() => setOpen(true)}
        className={cn('flex h-11 min-w-0 max-w-full items-center gap-1 rounded-lg px-2 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[var(--shell-ni-hover)]', FOCUS)}
      >
        <span className="truncate">{shown}</span>
        <ChevronDown className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      </button>
      <SectionSheet sections={sections} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** On its side, Today's title is the school; with several schools it opens the school list. */
function SchoolTitle() {
  const { t } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const navigate = useNavigate()
  const { schools, activeSchool, isTenantAdmin } = useSchoolChoices()
  const [open, setOpen] = useState(false)
  const name = activeSchool?.name
  const shown = (activeSchool as SchoolRecord | null | undefined)?.shortName?.trim() || name
  const text = 'truncate text-[1.0625rem] font-semibold leading-tight'
  if (!name) return <h1 className={`m-0 min-w-0 text-[rgb(var(--text-primary))] ${text}`}>{tNav('phoneTabs.today')}</h1>
  const label = t('phone.today.titleLabel', { school: shown })
  const action = schools.length >= 2 ? 'switch' : isTenantAdmin ? 'school' : null
  if (!action) {
    return (
      <h1 aria-label={label} className={`m-0 min-w-0 text-[rgb(var(--text-primary))] ${text}`}>
        {shown}
      </h1>
    )
  }
  const Chevron = action === 'switch' ? ChevronDown : ChevronRight
  return (
    <>
      <h1 aria-label={label} className="m-0 min-w-0">
        <button
          type="button"
          aria-haspopup={action === 'switch' ? 'dialog' : undefined}
          aria-label={t(action === 'switch' ? 'phone.today.chooseSchool' : 'phone.today.openSchool', { school: shown })}
          onClick={() => (action === 'switch' ? setOpen(true) : void navigate({ to: '/schools' }))}
          className={`-ms-1 flex min-h-11 max-w-full items-center gap-1 rounded-lg px-1 text-start text-[rgb(var(--text-primary))] hover:bg-[var(--shell-ni-hover)] ${text}`}
        >
          <span className="min-w-0 truncate">{shown}</span>
          <Chevron className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
        </button>
      </h1>
      {action === 'switch' && (
        <Sheet open={open} onClose={() => setOpen(false)} title={t('phone.today.chooseTitle')} padded={false} closeOnBack>
          <SchoolChoiceList asMenu={false} onDone={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  )
}

/** "‹ Settings" on a Settings page: the way back to the Settings list. */
function backToSettings(label: string) {
  return { label, href: '/settings' }
}

// ============================================================================
// The bars
// ============================================================================

/** Phone, upright. A pushed screen's page draws its own bar; every other screen gets this one. */
function PhonePortraitBar({ chrome }: { chrome: PhoneChrome | null }) {
  const { t } = useTranslation('settings')
  const { moduleId } = useSidebarModule()
  const pathname = usePathname().replace(/\/+$/, '')
  const titled = useShellScroll((s) => s.titled)
  const sections = useSections()
  const rootTitle = useRootTitle(chrome)
  const you = useYouInBar()
  const published = usePublishedPageActions()
  const actions = published && <BarActionButtons actions={published.actions} variant="phone" />
  const trailing =
    actions || you ? (
      <span className="flex items-center gap-2">
        {actions}
        {you && <YouButton />}
      </span>
    ) : undefined
  if (chrome?.chrome === 'pushed') return null

  if (rootTitle !== null) {
    return (
      <>
        <PhoneBar title={rootTitle} titled={titled} trailing={trailing} />
        <header className="flex flex-col px-[max(1rem,var(--safe-left))] pb-4">
          <LargeTitle title={rootTitle} />
          <SchoolLine />
        </header>
      </>
    )
  }

  if (moduleId === 'settings' && pathname !== '/settings') {
    return <PhoneBar title={sections?.section ?? ''} titled back={backToSettings(t('root.back'))} trailing={trailing} />
  }
  if (!sections && !trailing) return null
  // A page that declares nothing draws its own bar; the shell names the section above it, as words, not a menu:
  // the dock carries the module's places (SH-4).
  return (
    <header className="flex min-h-11 items-center gap-2 pt-[calc(var(--safe-top)+8px)] pl-[max(1rem,var(--safe-left))] pr-[max(0.75rem,var(--safe-right))]">
      <p className="m-0 min-w-0 flex-1 truncate text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-secondary))]">{sections?.section}</p>
      {trailing}
    </header>
  )
}

/** Phone on its side: one 44px bar with the tabs inline, the title and you. */
function PhoneLandscapeBar({ chrome, showTabs }: { chrome: PhoneChrome | null; showTabs: boolean }) {
  const { t } = useTranslation('nav')
  const { t: tSettings } = useTranslation('settings')
  const { moduleId } = useSidebarModule()
  const pathname = usePathname().replace(/\/+$/, '')
  const sections = useSections()
  const rootTitle = useRootTitle(chrome)
  const onHome = pathname === '/home'
  const published = usePublishedPageActions()
  const bar = 'flex h-[calc(44px+var(--safe-top))] flex-none items-center gap-1 bg-[var(--shell-page-bg)] pt-[var(--safe-top)] pl-[max(0.5rem,var(--safe-left))] pr-[max(0.5rem,var(--safe-right))]'
  const tabs = showTabs ? <InlineTabs /> : <span className="flex-1" />

  if (chrome?.chrome === 'pushed') {
    return (
      <header aria-label={t('globalHeader')} className={bar}>
        <InlineTabs />
      </header>
    )
  }
  let title: ReactNode = null
  if (onHome && !chrome) title = <SchoolTitle />
  else if (rootTitle !== null)
    title = sections ? (
      <h1 aria-label={rootTitle} className="m-0 min-w-0">
        <SectionMenu sections={sections} label={rootTitle} />
      </h1>
    ) : (
      <h1 className="m-0 min-w-0 truncate text-base font-semibold text-[rgb(var(--text-primary))]">{rootTitle}</h1>
    )
  else if (sections) title = <SectionMenu sections={sections} />
  const onSettingsPage = moduleId === 'settings' && pathname !== '/settings'
  return (
    <header aria-label={t('globalHeader')} className={cn(bar, (rootTitle !== null || onHome) && 'pl-[max(1rem,var(--safe-left))]')}>
      {onSettingsPage && (
        <Link
          to="/settings"
          aria-label={tSettings('root.backLabel')}
          className="flex h-11 min-w-11 flex-none items-center gap-0.5 rounded-lg pl-1 pr-2 text-base font-medium text-[rgb(var(--tint-ink))] no-underline hover:bg-[var(--shell-ni-hover)]"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
          {tSettings('root.back')}
        </Link>
      )}
      <div className={COMPACT_TITLE_BOX}>{title}</div>
      {tabs}
      {rootTitle !== null && <span ref={setPhoneChromeSlot} data-phone-bar-slot="trailing" className="flex flex-none items-center empty:hidden" />}
      {published && <BarActionButtons actions={published.actions} variant="phone" />}
      <AccountAvatarButton />
    </header>
  )
}

/**
 * A pushed screen's way back on a tablet in the hand: the page's own words when its frame names them,
 * else the place the route returns to (the dock's pushed level), in that place's name.
 */
function usePushedBack(chrome: PhoneChrome | null): TopBarBack | undefined {
  const { t } = useTranslation('nav')
  const pathname = usePathname()
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = phonePersona(user, schoolId)
  const parent = pushedFor(pathname, persona)
  const goBack = useGoBack(parent)
  const own = chrome?.chrome === 'pushed' ? chrome.pageBack : undefined
  if (own) return own
  if (!parent) return undefined
  const place = placeAt(parent, persona)
  return { label: place ? t(`phoneTabs.${place.labelKey}`) : parent === '/settings' ? t('settings') : t('dock.back'), onPress: goBack }
}

/**
 * iPad: no room at rest; once the title is under it, the title (and the school, with several) in its middle and
 * the screen's actions on the right. With `ipadAtRest` the head holds the actions from the first frame.
 */
function TabletHead({ chrome }: { chrome: PhoneChrome | null }) {
  const ref = useRef<HTMLElement>(null)
  useShellScrollPart('bar', ref)
  const titled = useShellScroll((s) => s.titled)
  const published = usePublishedPageActions()
  // A pushed screen's "‹ Students" holds the head at rest (kit `ipadHead()`: not .empty with a back).
  const back = usePushedBack(chrome)
  const atRest = !!published?.ipadAtRest || !!back
  const live = titled || atRest
  // The title stays centred, clear of the actions on its right: both sides give way by the actions' width (kit `fit()`).
  const acts = useRef<HTMLSpanElement>(null)
  const [actsWidth, setActsWidth] = useState(0)
  useLayoutEffect(() => setActsWidth(acts.current?.offsetWidth ?? 0), [published])
  const look = useShellScroll((s) => s.barLook)
  const frost = useShellScroll((s) => s.barFrost)
  const title = usePageTitle(titled)
  const { schools, activeSchool } = useSchoolChoices()
  const school = schools.length >= 2 ? activeSchool?.name : undefined
  return (
    <header
      ref={ref}
      data-top-bar="ipad"
      data-titled={titled ? 'true' : 'false'}
      className={cn(
        'ef-bar sticky top-0 z-30 flex h-14 flex-none items-center px-6',
        !atRest && '-mb-10',
        !live && 'pointer-events-none',
        look && `ef-look-${look}`,
        frost && 'ef-frost',
      )}
    >
      {back && <BackPill back={back} className="relative z-[1] max-w-[30%]" />}
      <span
        aria-hidden="true"
        style={actsWidth ? { insetInline: `max(10rem, ${actsWidth + 36}px)` } : undefined}
        className={cn(
          'pointer-events-none absolute inset-x-40 flex flex-col items-center text-center',
          'transition-[opacity,translate] duration-[var(--duration-base)] ease-[var(--ease-out)] motion-reduce:transition-none',
          titled && title ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0 motion-reduce:translate-y-0',
        )}
      >
        <b className="max-w-full truncate text-base font-semibold leading-5 text-[rgb(var(--text-primary))]">{title}</b>
        {school && <i className="max-w-full truncate text-xs not-italic leading-4 text-[rgb(var(--text-secondary))]">{school}</i>}
      </span>
      {published && (
        <span
          ref={acts}
          data-head-actions={atRest ? 'rest' : 'titled'}
          inert={!live}
          className={cn(
            'relative ms-auto flex',
            'transition-[opacity,translate] duration-[var(--duration-base)] ease-[var(--ease-out)] motion-reduce:transition-none',
            live ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0 motion-reduce:translate-y-0',
          )}
        >
          <BarActionButtons actions={published.actions} variant="ipad" />
        </span>
      )}
    </header>
  )
}

/** The search field in the desktop bar (kit `kTrig`), once a search surface has registered (FS-17). */
function SearchField() {
  const { t } = useTranslation('nav')
  const available = useSearchAvailable()
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  if (!available) return null
  return (
    <button
      type="button"
      data-bar-search=""
      aria-label={t('search.label')}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K /"
      onClick={() => openSearch()}
      className={cn('ef-glass-clear-control ef-press flex h-9 w-70 flex-none items-center gap-2 rounded-full pe-2 ps-3 text-start text-sm text-[rgb(var(--text-secondary))]', FOCUS)}
    >
      <Search aria-hidden="true" className="h-4 w-4 flex-none" />
      <span aria-hidden="true" className="min-w-0 flex-1 truncate">
        {t('search.hint')}
      </span>
      <kbd aria-hidden="true" className="flex-none rounded-md bg-[rgb(var(--background-tertiary))] px-1.5 font-sans text-xs leading-5 text-[rgb(var(--text-secondary))]">
        {mac ? '⌘K' : 'Ctrl K'}
      </kbd>
    </button>
  )
}

/** The desktop's sidebar toggle (N-12): a round glass button, its name and shortcut in the tooltip. */
function SidebarToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { t } = useTranslation('nav')
  const label = collapsed ? t('sidebarToggle.show') : t('sidebarToggle.hide')
  const shortcut = shortcutLabel(typeof navigator === 'undefined' ? '' : navigator.platform)
  return (
    <Tooltip content={`${label} (${shortcut})`} side="bottom">
      <button
        type="button"
        onClick={onToggle}
        aria-label={label}
        aria-expanded={!collapsed}
        aria-keyshortcuts="Meta+Backslash Control+Backslash"
        data-sidebar-toggle=""
        className={cn('ef-glass-clear-control ef-press -ms-1 grid h-9 w-9 flex-none place-items-center rounded-full text-[rgb(var(--text-primary))]', FOCUS)}
      >
        <PanelLeft aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
      </button>
    </Tooltip>
  )
}

/** Desktop, and a tablet with a pointer: clear at rest, the scroll edge as content passes under it. */
function WideBar({ sidebar }: { sidebar?: { collapsed: boolean; onToggle: () => void } }) {
  const { t } = useTranslation('nav')
  const ref = useRef<HTMLElement>(null)
  useShellScrollPart('bar', ref)
  const titled = useShellScroll((s) => s.titled)
  const look = useShellScroll((s) => s.barLook)
  const frost = useShellScroll((s) => s.barFrost)
  const title = usePageTitle(titled)
  return (
    <header
      ref={ref}
      aria-label={t('globalHeader')}
      data-top-bar="wide"
      data-titled={titled ? 'true' : 'false'}
      className={cn('ef-bar sticky top-0 z-30 flex h-14 flex-none items-center gap-3 px-8', look && `ef-look-${look}`, frost && 'ef-frost')}
    >
      {sidebar && <SidebarToggle collapsed={sidebar.collapsed} onToggle={sidebar.onToggle} />}
      <div data-crumb="" className="flex min-w-0 items-center empty:hidden">
        <Breadcrumbs />
      </div>
      <span
        aria-hidden="true"
        className={cn(
          'min-w-0 truncate text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-primary))] [[data-crumb]:not(:empty)~&]:hidden',
          'transition-[opacity,translate] duration-[var(--duration-base)] ease-[var(--ease-out)] motion-reduce:transition-none',
          titled && title ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0 motion-reduce:translate-y-0',
        )}
      >
        {title}
      </span>
      <span className="flex-1" />
      <SearchField />
    </header>
  )
}

export type TopBarKind = 'phone' | 'phone-landscape' | 'ipad' | 'wide'

export function TopBar({
  kind,
  chrome,
  showTabs = true,
  sidebar,
}: {
  kind: TopBarKind
  chrome: PhoneChrome | null
  showTabs?: boolean
  /** Desktop only: the sidebar's state and its toggle. */
  sidebar?: { collapsed: boolean; onToggle: () => void }
}) {
  if (kind === 'phone') return <PhonePortraitBar chrome={chrome} />
  if (kind === 'phone-landscape') return <PhoneLandscapeBar chrome={chrome} showTabs={showTabs} />
  if (kind === 'ipad') return <TabletHead chrome={chrome} />
  return <WideBar sidebar={sidebar} />
}

