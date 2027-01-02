/**
 * The one top bar (FS-7; kit `phoneBar()`, `ipadHead()`, `topbar()`). It
 * replaces the phone header, the compact bar, Today's header and
 * the wide header. Every bar is clear at rest, with a scroll edge that rises
 * as content passes under it, and takes the screen's name once the large
 * title has scrolled under it (the shell's scroll owner, FS-5).
 *
 * - Phone (upright or on its side), root screen: an empty 52px bar (in a module, you end it:
 *   the 36px avatar, DK-10), then the large title (Anek 30 / 36) and, with
 *   several schools, the school's name to switch. No search: search lives in
 *   the dock (DK-13). A pushed screen's page draws its own bar
 *   (MobilePageFrame), "‹ Previous screen" from the first frame; a page that
 *   draws only a head gets the glass alone, with its name once scrolled. The
 *   screen's own actions (`usePageActions`: Admit, Select) sit at the bar's
 *   end, before you (kit `.pact`).
 * - Tablet in the hand (iPad): the head takes no room at rest, except on
 *   Back and on Academics; once the title is under it, it carries the title (and the school's name with several
 *   schools) in its middle and the screen's actions on the right, inert
 *   until then (kit `.ih-act`). A screen that leaves its actions to the head
 *   (`ipadAtRest`, kit `ipadAction`) gets a head that holds them at rest.
 * - Desktop and a tablet with a pointer: the sidebar toggle (⌘\), the trail
 *   (or the title once scrolled, when there is no trail), then the search
 *   field (FS-17). It carries no page actions: those stay in the page head.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { PanelLeft, Search } from 'lucide-react'
import { Avatar, BackPill, BarActionButtons, TopBar as PhoneBar, Tooltip, cn, useBarLine, useHeadControlsPlace, usePublishedPageActions, useSchoolLinePlaces, useShellScroll, useShellScrollPart, type TopBarBack } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { type PhoneChrome } from '@edforge/config/phone-chrome'
import { openAccountSheet } from '@edforge/config/account-sheet'
import { openSearch } from '@edforge/config/search-channel'
import { useDockOwnsBack, useDockPlaceValue, useFramePageValue } from '@edforge/config/dock-place'
import { useAuthStore } from '../../stores/auth.store'
import { useSidebarModule, useActiveNavItem, usePathname } from '../../hooks/useSidebarModule'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { shortcutLabel } from '../../lib/sidebar-collapse'
import { usePushedBack, useSearchAvailable } from './Dock'
import { Breadcrumbs } from './Breadcrumbs'
import { usePagePart } from '../../hooks/usePagePart'
import { SchoolLine } from './SchoolLine'

/** The room the kit keeps between the title and a control. */
const TITLE_GAP = 12

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'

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


/** A root screen's title: the page's (MobilePageFrame `chrome: 'root'`), or Today's before its page has published. */
function useRootTitle(chrome: PhoneChrome | null): string | null {
  const { t } = useTranslation('nav')
  const onHome = usePathname().replace(/\/+$/, '') === '/home'
  if (chrome?.chrome === 'root') return chrome.title
  return onHome && !chrome ? t('phoneTabs.today') : null
}

/** Inside a module, at its module level (admin, principal), you end the phone's top bar (DK-10). */

/**
 * The heading the wide bars carry: the page's first h1. The bar holds it faded at rest and shows it once the
 * heading scrolls under (kit `ipadHead`), so it is read as soon as the page draws one.
 */
function usePageTitle(titled: boolean): { title: string; atRest: boolean } {
  const pathname = usePathname()
  const [{ title, atRest }, setHead] = useState({ title: '', atRest: false })
  useLayoutEffect(() => {
    const main = document.getElementById('main-content')
    const read = () => {
      // A phone's receipt draws its name as a heading where the bar would hold it, so there is no h1 to read.
      const h1 = main?.querySelector('h1, [role="heading"][aria-level="1"]')
      setHead({ title: h1?.getAttribute('aria-label') || h1?.textContent?.trim() || '', atRest: !!h1?.hasAttribute('data-head-at-rest') })
      return !!h1
    }
    if (read() || !main) return
    const watch = new MutationObserver(() => {
      if (read()) watch.disconnect()
    })
    watch.observe(main, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [titled, pathname])
  return { title, atRest }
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

/** A root screen's large title: it scrolls under the bar, which then carries it. */
function LargeTitle({ title, tight }: { title: string; tight?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useShellScrollPart('title', ref)
  return (
    <h1 ref={ref} className="ef-ltitle" data-tight={tight || undefined}>
      {title}
    </h1>
  )
}

/** "‹ Settings" on a Settings page: the way back to the Settings list. */
function backToSettings(label: string): TopBarBack {
  return { label, href: '/settings' }
}

// ============================================================================
// The bars
// ============================================================================

/**
 * The glass over a page that draws its own head (kit `.pbar`): clear at rest, and once that head has scrolled under
 * it, the page's name. A page with a bar of its own keeps only that one.
 */
function GlassBar({ fallback }: { fallback: string }) {
  const titled = useShellScroll((s) => s.titled)
  const { title } = usePageTitle(titled)
  const own = usePagePart('[data-top-bar]:not([data-glass-bar])', true)
  if (own) return null
  return <PhoneBar title={title || fallback} titled={titled} overlay glass />
}

/** Phone, upright or on its side. A page that draws its own head gets the glass alone. */
function PhoneTopBar({ chrome }: { chrome: PhoneChrome | null }) {
  const { t } = useTranslation('settings')
  const { moduleId } = useSidebarModule()
  const pathname = usePathname().replace(/\/+$/, '')
  const titled = useShellScroll((s) => s.titled)
  const sections = useSections()
  const rootTitle = useRootTitle(chrome)
  const published = usePublishedPageActions()
  const line = useBarLine()
  // A student's record opens on the student: the approved frame names no section above it.
  const record = /^\/academics\/students\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pathname)
  const onRecord = useDockPlaceValue()?.shape === 'record'
  const drawnPage = !!useFramePageValue()
  // A page that draws the school after its own line has the bar leave the name out (kit Finance `.f-school`).
  const pageNamesSchool = useSchoolLinePlaces().some((place) => place.dataset.pageSchoolLine === 'plain')
  const actions = published && <BarActionButtons actions={published.actions} variant="phone" />
  const trailing =
    actions ? <span className="flex items-center gap-2">{actions}</span> : undefined
  const glass = <GlassBar fallback={chrome?.title ?? ''} />
  if (chrome?.chrome === 'pushed') return glass

  // A task's done step is a pushed screen the shell draws: "‹ Students", you, and the task's name.
  if (chrome?.taskDone) {
    return (
      <>
        <PhoneBar title={chrome.title} titled={titled} back={chrome.pageBack} trailing={<YouButton />} />
        <header className="flex flex-col px-[max(1rem,var(--safe-left))] pb-2">
          <LargeTitle title={chrome.title} />
        </header>
      </>
    )
  }

  if (rootTitle !== null) {
    return (
      <>
        <PhoneBar title={rootTitle} titled={titled} trailing={trailing} line={line} overlay={!trailing} />
        {!chrome?.ownTitle && (
          <header
            className={cn(
              'flex flex-col px-[max(1rem,var(--safe-left))]',
              trailing ? 'pb-4' : cn('pt-[calc(var(--safe-top)+4px)] [&>button]:mt-3.75', pageNamesSchool ? 'pb-3' : 'pb-1'),
            )}
          >
            <LargeTitle title={rootTitle} tight={moduleId === 'finance'} />
            {!pageNamesSchool && <SchoolLine />}
          </header>
        )}
      </>
    )
  }

  if (moduleId === 'settings' && pathname !== '/settings') {
    return <PhoneBar title={sections?.section ?? ''} titled back={backToSettings(t('root.back'))} trailing={trailing} />
  }
  // A record page names itself and the dock goes back.
  if (!trailing && (!sections || onRecord)) return glass
  // So does a page drawn as designed: no section word over it, and the room for the status bar that word gave.
  if (!trailing && drawnPage) {
    return (
      <>
        {glass}
        <div aria-hidden="true" className="h-[calc(var(--safe-top)+8px)] flex-none" />
      </>
    )
  }
  // A page that declares nothing draws its own bar; the shell names the section above it, as words, not a menu:
  // the dock carries the module's places (SH-4).
  return (
    <header className="flex min-h-11 items-center gap-2 pt-[calc(var(--safe-top)+8px)] pl-[max(1rem,var(--safe-left))] pr-[max(0.75rem,var(--safe-right))]">
      <p className="m-0 min-w-0 flex-1 truncate text-phone-subhead font-semibold leading-5 text-[rgb(var(--text-secondary))]">{record ? '' : sections?.section}</p>
      {trailing}
    </header>
  )
}

interface TitleFit {
  at: 'middle' | 'lead' | 'none'
  left: number
  right: number
}

/**
 * Where the iPad head's title goes (kit `fit()`): the middle when it fits between the controls, the leading edge
 * when only that fits, and nowhere when neither does. It is measured, and again when the head or its controls resize.
 */
function useTitleFit(head: RefObject<HTMLElement | null>, says: string): TitleFit | undefined {
  const [fit, setFit] = useState<TitleFit>()
  useLayoutEffect(() => {
    const bar = head.current
    const words = bar?.querySelector<HTMLElement>('[data-head-title]')
    if (!bar || !words) return
    const measure = () => {
      const box = bar.getBoundingClientRect()
      if (!box.width) return
      const pad = parseFloat(getComputedStyle(bar).paddingLeft) || 0
      const back = words.previousElementSibling?.getBoundingClientRect()
      const acts = words.nextElementSibling?.getBoundingClientRect()
      const from = back?.width ? back.right : box.left + pad
      const to = acts?.width ? acts.left : box.right - pad
      const range = document.createRange()
      const width = Math.max(
        ...[...words.children].map((line) => {
          range.selectNodeContents(line)
          return range.getBoundingClientRect().width
        }),
      )
      const middle = (box.left + box.right) / 2
      const half = Math.min(middle - from, to - middle) - TITLE_GAP
      const next: TitleFit =
        width / 2 <= half
          ? { at: 'middle', left: box.width / 2 - half, right: box.width / 2 - half }
          : { at: to - from - 2 * TITLE_GAP >= Math.min(width, 96) ? 'lead' : 'none', left: from + TITLE_GAP - box.left, right: box.right - to + TITLE_GAP }
      setFit((now) => (now && now.at === next.at && now.left === next.left && now.right === next.right ? now : next))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(bar)
    if (words.nextElementSibling) watch.observe(words.nextElementSibling)
    return () => watch.disconnect()
  }, [head, says])
  return fit
}

/**
 * iPad: no room at rest outside Academics; once the title is under it, the title (and the school, with several) and the
 * screen's actions, or the page's own controls (`HeadControls`), on the right. With `ipadAtRest` the head holds the actions from the first frame.
 */
function TabletHead({ chrome }: { chrome: PhoneChrome | null }) {
  const ref = useRef<HTMLElement>(null)
  useShellScrollPart('bar', ref)
  const titled = useShellScroll((s) => s.titled)
  const page = usePublishedPageActions()
  // The page's job lives in the dock, so the head doesn't repeat it once the page scrolls (kit contextDock, `.ih-act`).
  const jobs = useDockPlaceValue()?.jobs
  const kept = page && jobs ? page.actions.filter((a) => !(a.label in jobs)) : page?.actions
  const published = page && kept?.length ? { ...page, actions: kept } : null
  // A pushed screen's "‹ Students" holds the head at rest (kit `ipadHead()`: not .empty with a back).
  const pushedBack = usePushedBack(chrome)
  const dockBack = useDockOwnsBack()
  const back = dockBack ? undefined : pushedBack
  const atRest = !!published?.ipadAtRest || !!back
  const live = titled || atRest
  // With Back in the dock the head draws no pill but keeps its room: the kit's is still not `.empty` (h1 at 64).
  // Academics' approved iPad frames keep it too, for every persona and state, so the frame goes by the module.
  const academics = useSidebarModule().moduleId === 'academics'
  const room = atRest || dockBack || academics
  const [controls, controlsPlace] = useHeadControlsPlace()
  const look = useShellScroll((s) => s.barLook)
  const frost = useShellScroll((s) => s.barFrost)
  const { title, atRest: titleAtRest } = usePageTitle(titled)
  const { schools, activeSchool } = useSchoolChoices()
  // A title the head holds from the start stands alone, as the drawn record head does.
  const school = schools.length >= 2 && !titleAtRest ? activeSchool?.name : undefined
  const fit = useTitleFit(ref, `${title}|${school ?? ''}|${back?.label ?? ''}|${controls}|${published?.actions.map((a) => a.label).join() ?? ''}`)
  return (
    <header
      ref={ref}
      data-top-bar="ipad"
      data-titled={titled ? 'true' : 'false'}
      className={cn(
        'ef-bar sticky top-0 z-30 flex h-14 flex-none items-center px-6',
        !room && '-mb-10',
        !live && 'pointer-events-none',
        look && `ef-look-${look}`,
        frost && 'ef-frost',
      )}
    >
      {back && <BackPill back={back} className="relative z-[1] max-w-[30%]" />}
      <span
        aria-hidden={titleAtRest ? undefined : true}
        role={titleAtRest ? 'heading' : undefined}
        aria-level={titleAtRest ? 1 : undefined}
        data-head-title={fit?.at ?? 'middle'}
        style={fit && { left: fit.left, right: fit.right }}
        className={cn(
          'pointer-events-none absolute inset-x-40 flex flex-col',
          fit?.at === 'lead' ? 'items-start text-start' : 'items-center text-center',
          fit?.at === 'none' && 'invisible',
          'transition-[opacity,translate] duration-[var(--duration-base)] ease-[var(--ease-out)] motion-reduce:transition-none',
          (titled || titleAtRest) && title ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0 motion-reduce:translate-y-0',
        )}
      >
        <b className="max-w-full truncate text-base font-semibold leading-5 text-[rgb(var(--text-primary))]">{title}</b>
        {school && <i className="max-w-full truncate text-xs not-italic leading-4 text-[rgb(var(--text-secondary))]">{school}</i>}
      </span>
      {(published || controls) && (
        <span
          data-head-actions={atRest ? 'rest' : 'titled'}
          inert={!live}
          className={cn(
            'relative ms-auto flex',
            'transition-[opacity,translate] duration-[var(--duration-base)] ease-[var(--ease-out)] motion-reduce:transition-none',
            live ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0 motion-reduce:translate-y-0',
          )}
        >
          {controls && <span ref={controlsPlace} className="flex" />}
          {published && <BarActionButtons actions={published.actions} variant="ipad" />}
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
      aria-label={t('search.trigger')}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K /"
      onClick={() => openSearch()}
      className={cn('ef-glass-clear-control ef-press flex h-9 w-70 flex-none max-lg:h-11 pointer-coarse:h-11 items-center gap-2 rounded-full pe-2 ps-3 text-start text-sm text-[rgb(var(--text-secondary))]', FOCUS)}
    >
      <Search aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
      <span aria-hidden="true" className="min-w-0 flex-1 truncate">
        {t('search.hint')}
      </span>
      {/* Drawn by CSS so the shortcut is not part of the button's visible words (WCAG 2.5.3). */}
      <kbd aria-hidden="true" data-keys={mac ? '⌘K' : 'Ctrl K'} className="ef-kbd flex-none before:content-[attr(data-keys)]" />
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
  const { title } = usePageTitle(titled)
  // A task page that draws its own way back above its title has no trail here (kit topbar, Bill students). One that
  // draws none keeps it, as Take attendance does.
  const task = useDockPlaceValue()?.shape === 'task'
  const ownBack = usePagePart('[data-page-head] > :is(a, button)', task)
  // A task's refused page is drawn with no trail; it marks itself.
  const noTrail = usePagePart('[data-no-trail]', true)
  return (
    <header
      ref={ref}
      aria-label={t('globalHeader')}
      data-top-bar="wide"
      data-titled={titled ? 'true' : 'false'}
      className={cn('ef-bar sticky top-0 z-30 flex h-14 flex-none items-center gap-3 px-8', look && `ef-look-${look}`, frost && 'ef-frost')}
    >
      {sidebar && <SidebarToggle collapsed={sidebar.collapsed} onToggle={sidebar.onToggle} />}
      {!ownBack && !noTrail && (
        <div data-crumb="" className="flex min-w-0 items-center empty:hidden">
          <Breadcrumbs />
        </div>
      )}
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

export type TopBarKind = 'phone' | 'ipad' | 'wide'

export function TopBar({
  kind,
  chrome,
  sidebar,
}: {
  kind: TopBarKind
  chrome: PhoneChrome | null
  /** Desktop only: the sidebar's state and its toggle. */
  sidebar?: { collapsed: boolean; onToggle: () => void }
}) {
  if (kind === 'phone') return <PhoneTopBar chrome={chrome} />
  if (kind === 'ipad') return <TabletHead chrome={chrome} />
  return <WideBar sidebar={sidebar} />
}

