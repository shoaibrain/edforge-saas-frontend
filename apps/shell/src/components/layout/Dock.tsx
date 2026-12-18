/**
 * The dock (D-15, DK-4, DK-13, DK-14; boards D1 to D8): one clear glass row
 * floating over the content, on an upright phone and on a tablet held in the
 * hand. Its level comes from `deriveDock` (route, module, persona), never
 * from history or usage:
 *
 * - Level 1: the persona's places, the search circle, then you (the account
 *   circle, always the signed-in person: R-28, DK-10).
 * - Level 2, inside a module (admin, principal): the Today circle (hold it,
 *   or press ↑, for the area switch), the module's four places and search.
 *   On a phone you stay at the end of the top bar instead (four words, three
 *   circles and you do not fit in 370px); on a tablet you end the row.
 * - Pushed: the screen's own actions (N-8), its back in the top bar.
 *
 * Each place has EdForge's own glyph, drawn in line and filled where you are
 * under a glass lens; its word sits under it on a phone and beside it on a
 * tablet. Scrolling down slims the row (54 to 44px on a phone) and folds the
 * words; the shell's scroll owner decides (FS-5). On a narrow phone the row
 * first tightens, then folds its words, and never cuts one: `useDockFit`
 * measures the whole row on load and resize, never on scroll.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { Check, ChevronLeft, MoreHorizontal, Search, type LucideIcon } from 'lucide-react'
import { Avatar, PlaceGlyph, Sheet, cn, shellScroll, useShellScroll, useShellScrollPart, type PlaceGlyphId } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import type { PhoneChromeAction } from '@edforge/config/phone-chrome'
import { returnToAccount } from '@edforge/config/account-sheet'
import { isSearchAvailable, openSearch, subscribeSearch } from '@edforge/config/search-channel'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { usePhoneChrome } from '../../hooks/usePhoneChrome'
import { useDockCounts } from '../../hooks/useDockCounts'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { preloadFor, useTabLayout } from '../../hooks/useTabLayout'
import { DOCK_HOLD_MS, MAX_TABS, dockTapAllowed, matchActiveTab } from '../../lib/tab-bar'
import { deriveDock, dockNavGroups, type DockModel, type DockPlace } from '../../lib/phone-dock'
import { phonePersona } from '../../lib/phone-persona'
import type { NavItemGroup } from '../../config/sidebar-modules'
import { AccountSheet } from './AccountSheet'

const NO_GROUPS: NavItemGroup[] = []

export type DockDevice = 'phone' | 'ipad'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'
const CIRCLE = cn('ef-dock-circ ef-glass-clear', FOCUS)

/** True once a search surface (the ⌘K CommandBar, FS-17) has registered. */
export function useSearchAvailable(): boolean {
  return useSyncExternalStore(subscribeSearch, isSearchAvailable, () => false)
}

/**
 * Press and hold: `onHold` after 420 ms. The click that ends a hold is
 * swallowed (`swallow` returns true once for it), so the hold never navigates.
 */
function useHold(onHold: () => void) {
  const timer = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const start = useCallback(() => {
    fired.current = false
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      fired.current = true
      onHold()
    }, DOCK_HOLD_MS)
  }, [onHold])
  const end = useCallback(() => window.clearTimeout(timer.current), [])
  const swallow = useCallback(() => {
    const was = fired.current
    fired.current = false
    return was
  }, [])
  return { start, end, swallow }
}

function noMenu(e: MouseEvent) {
  e.preventDefault()
}

type DockFit = '' | 'tight' | 'fold'

/**
 * fitDock (DK-13): on a phone, the row tightens when the whole row (both
 * ends, not only the capsule) runs past the screen, and folds its words when
 * tight is not enough. Measured at rest with transitions off, on load,
 * resize and whenever the places or the language change; never on scroll.
 */
function useDockFit(row: RefObject<HTMLDivElement | null>, device: DockDevice, key: string): DockFit {
  const [fit, setFit] = useState<DockFit>('')
  const measure = useCallback(() => {
    const el = row.current
    if (!el || device !== 'phone') {
      setFit('')
      return
    }
    const className = el.className
    const condensed = el.getAttribute('data-condensed')
    el.removeAttribute('data-condensed')
    el.classList.add('dk-measure')
    el.classList.remove('dk-tight', 'dk-fold')
    const parts = () => [...el.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.hasAttribute('data-dock-part'))
    const over = () => {
      const r = el.getBoundingClientRect()
      const cap = el.querySelector<HTMLElement>('.ef-dock-cap')
      const ps = parts()
      if (cap && cap.scrollWidth > cap.clientWidth + 1) return true
      if (ps.length === 0) return false
      return ps[0].getBoundingClientRect().left < r.left - 1 || ps[ps.length - 1].getBoundingClientRect().right > r.right + 1
    }
    let next: DockFit = ''
    if (over()) {
      el.classList.add('dk-tight')
      next = over() ? 'fold' : 'tight'
    }
    void el.offsetWidth
    el.className = className
    if (condensed !== null) el.setAttribute('data-condensed', condensed)
    setFit(next)
  }, [row, device])
  useLayoutEffect(measure, [measure, key])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])
  return fit
}

interface TabView {
  id: string
  href: string
  icon: LucideIcon
  glyph?: PlaceGlyphId
  label: string
  badge: number
}

function useBadgeText() {
  const { i18n } = useTranslation('nav')
  return useCallback((n: number) => (n > 99 ? `${localDigits(99, i18n.language)}+` : localDigits(n, i18n.language)), [i18n.language])
}

function PlaceMark({ glyph, icon: Icon, on }: { glyph?: PlaceGlyphId; icon: LucideIcon; on: boolean }) {
  return glyph ? <PlaceGlyph id={glyph} on={on} /> : <Icon aria-hidden="true" strokeWidth={on ? 2.1 : 1.8} />
}

function DockTab({ tab, active, onPress }: { tab: TabView; active: boolean; onPress: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  const { t, i18n } = useTranslation('nav')
  const badgeText = useBadgeText()
  const label = tab.badge > 0 ? t('dock.needYou', { label: tab.label, n: localDigits(tab.badge, i18n.language), count: tab.badge }) : undefined
  return (
    <Link
      to={tab.href}
      // The dock picks the active place itself; exact keeps the router from also marking Overview on every module page.
      activeOptions={{ exact: true }}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      draggable={false}
      data-dock-tab={tab.id}
      onPointerDown={() => preloadFor(tab.href)}
      onContextMenu={noMenu}
      onFocus={() => preloadFor(tab.href)}
      onClick={onPress}
      className={cn('ef-dock-tab', FOCUS)}
    >
      <PlaceMark glyph={tab.glyph} icon={tab.icon} on={active} />
      <span className="ef-dock-name" data-dock-name="">
        {tab.label}
      </span>
      {tab.badge > 0 && (
        <span aria-hidden="true" data-dock-badge="" className="ef-dock-badge">
          {badgeText(tab.badge)}
        </span>
      )}
    </Link>
  )
}

/** The capsule of places: the persona's (Level 1) or a module's four (Level 2). */
function Capsule({ label, tabs, activeId, tapAllowed, children }: {
  label: string
  tabs: TabView[]
  activeId: string | null
  tapAllowed: () => boolean
  children?: ReactNode
}) {
  const press = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!tapAllowed()) e.preventDefault()
  }
  return (
    <nav aria-label={label} data-dock-part="" className="ef-dock-cap ef-glass-clear">
      {tabs.map((tab) => (
        <DockTab key={tab.id} tab={tab} active={tab.id === activeId} onPress={press} />
      ))}
      {children}
    </nav>
  )
}

/** Search, at the trailing end of the row before you (DK-13). Drawn once a search surface has registered. */
function SearchCircle() {
  const { t } = useTranslation('nav')
  const available = useSearchAvailable()
  if (!available) return null
  return (
    <button type="button" data-dock-part="" data-dock-search="" aria-label={t('dock.search')} aria-keyshortcuts="Meta+K /" onClick={() => openSearch()} className={CIRCLE}>
      <Search aria-hidden="true" strokeWidth={1.9} />
    </button>
  )
}

/** You: the account circle, always the signed-in person, never another action (R-28, DK-10). */
function MeCircle({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const src = useCurrentUserAvatar()
  if (!user) return null
  const name = user.displayName || user.name
  return (
    <button
      type="button"
      data-dock-part=""
      data-dock-me=""
      aria-label={t('dock.you', { name })}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onOpen}
      className={CIRCLE}
    >
      <Avatar decorative name={name} src={src} className="ef-dock-av ring-0" />
    </button>
  )
}

/** The area switch above the Today circle (board D6): Today and the areas the person may open, each with its glyph. */
function Switcher({ places, onClose, label }: { places: DockPlace[]; onClose: () => void; label: string }) {
  const { t } = useTranslation('nav')
  const menu = useRef<HTMLDivElement>(null)
  useEffect(() => {
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [])
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      items[(at + step + items.length) % items.length]?.focus()
    }
  }
  return (
    <div ref={menu} role="menu" aria-label={label} onKeyDown={onKeyDown} className="ef-glass absolute bottom-[calc(100%+8px)] left-0 w-53 rounded-[22px] p-1.5">
      {places.map((place) => (
        <Link
          key={place.id}
          to={place.href}
          role="menuitem"
          tabIndex={-1}
          onPointerDown={() => preloadFor(place.href)}
          onClick={onClose}
          className={cn('flex h-11 w-full items-center gap-3 rounded-2xl px-3 text-phone-subhead font-medium text-[rgb(var(--text-primary))] no-underline active:bg-[rgb(var(--background-tertiary))]', FOCUS)}
        >
          <span className="grid h-7 w-7 flex-none place-items-center [&>svg]:h-5.5 [&>svg]:w-5.5">
            <PlaceMark glyph={place.glyph} icon={place.icon} on={false} />
          </span>
          {t(`phoneTabs.${place.labelKey}`)}
        </Link>
      ))}
    </div>
  )
}

/** Level 2's Today circle: the school house, back to Today; hold it (or press ↑) for the area switch. */
function TodayCircle({ switcher }: { switcher: DockPlace[] }) {
  const { t } = useTranslation('nav')
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const openMenu = useCallback(() => setOpen(true), [])
  const hold = useHold(openMenu)
  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  return (
    <div ref={box} data-dock-part="" className="relative flex-none">
      <button
        ref={button}
        type="button"
        data-dock-home=""
        aria-label={t('phoneTabs.today')}
        aria-description={t('dock.leadHint')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-keyshortcuts="ArrowUp"
        onPointerDown={hold.start}
        onPointerUp={hold.end}
        onPointerLeave={hold.end}
        onPointerCancel={hold.end}
        onContextMenu={noMenu}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
          }
        }}
        onClick={() => {
          if (hold.swallow()) return
          if (open) close(false)
          else void navigate({ to: '/home' })
        }}
        className={CIRCLE}
      >
        <PlaceGlyph id="today" />
      </button>
      {open && switcher.length > 0 && <Switcher places={switcher} label={t('dock.switcher')} onClose={() => close(true)} />}
    </div>
  )
}

function ActionIcon({ action }: { action: PhoneChromeAction }) {
  const Icon = action.icon
  return Icon ? <Icon aria-hidden="true" /> : null
}

/**
 * A pushed screen trades the places for its own actions (N-8): at most one
 * secondary, then the primary, filled, in one glass row. Its back is in the
 * top bar; a pushed route whose page draws no bar of its own keeps a back
 * circle here.
 */
function PushedDock({ parent }: { parent: string }) {
  const { t } = useTranslation('nav')
  const router = useRouter()
  const navigate = useNavigate()
  const chrome = usePhoneChrome()
  const framed = chrome?.chrome === 'pushed'
  const primary = framed ? chrome.primaryAction : undefined
  const secondary = framed ? chrome.secondaryAction : undefined
  const instead = framed ? chrome.back : undefined
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  // On the account sheet's trip the back is the page's "‹ Account": the opener, with the sheet again (#760).
  const back = () => {
    if (returnToAccount(pathname)) return
    if (router.history.canGoBack()) router.history.back()
    else void navigate({ to: parent })
  }
  return (
    <>
      {!framed && (
        <button type="button" data-dock-part="" aria-label={t('dock.back')} onClick={back} className={CIRCLE}>
          <ChevronLeft aria-hidden="true" strokeWidth={2.2} />
        </button>
      )}
      {(primary || secondary || instead) && (
        <div data-dock-part="" className="ef-dock-act ef-glass-clear">
          {instead && (
            <button type="button" onClick={instead.onPress} data-dock-instead="" className={cn('ef-dock-btn', FOCUS)}>
              <span>{instead.label}</span>
            </button>
          )}
          {secondary && (
            <button type="button" disabled={secondary.enabled === false} onClick={secondary.onPress} data-dock-secondary="" className={cn('ef-dock-btn', FOCUS)}>
              <ActionIcon action={secondary} />
              <span>{secondary.label}</span>
            </button>
          )}
          {primary && (
            <button type="button" disabled={primary.enabled === false} onClick={primary.onPress} data-dock-primary="" data-filled="" className={cn('ef-dock-btn', FOCUS)}>
              <ActionIcon action={primary} />
              <span>{primary.label}</span>
            </button>
          )}
        </div>
      )}
    </>
  )
}

interface AccountControl {
  open: boolean
  onOpen: () => void
}

/** Students and parents: their portal tabs, More, and you, in the same glass row (P10). */
function PortalDock({ pathname, tapAllowed, account }: { pathname: string; tapAllowed: () => boolean; account: AccountControl }) {
  const { t } = useTranslation('nav')
  const { tabs, more, layout } = useTabLayout(MAX_TABS - 1)
  const [moreOpen, setMoreOpen] = useState(false)
  const active = matchActiveTab(pathname, layout)
  const views = tabs.map((tab) => ({ ...tab, badge: 0 }))
  return (
    <>
      <Capsule label={t('tabBar.label')} tabs={views} activeId={active} tapAllowed={tapAllowed}>
        {more.length > 0 && (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-current={active === 'more' ? 'page' : undefined}
            onClick={() => setMoreOpen(true)}
            className={cn('ef-dock-tab', FOCUS)}
          >
            <MoreHorizontal aria-hidden="true" strokeWidth={1.9} />
            <span className="ef-dock-name">{t('tabBar.more')}</span>
          </button>
        )}
      </Capsule>
      <SearchCircle />
      <MeCircle open={account.open} onOpen={account.onOpen} />
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t('tabBar.more')} padded={false}>
        <ul className="pb-2">
          {more.map((item) => {
            const Icon = item.icon
            const path = item.href.split('?')[0]
            const isHere = pathname === path || pathname.startsWith(`${path}/`)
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
  )
}

export function Dock({ device }: { device: DockDevice }) {
  const { t, i18n } = useTranslation('nav')
  const location = useRouterState({ select: (s) => s.location })
  const pathname = location.pathname
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = phonePersona(user, schoolId)
  const groups = useSecureNavGroups(persona ? dockNavGroups(persona) : NO_GROUPS)
  const allowed = useMemo(() => new Set(groups.flatMap((g) => g.items.map((item) => item.id))), [groups])
  const counts = useDockCounts(persona, allowed)
  const chrome = usePhoneChrome()
  const hideTabBar = chrome?.hideTabBar
  // A list in selection mode turns any level's dock into Done plus its action (DT-4).
  const selecting = chrome?.chrome === 'pushed' && !!chrome.back
  const derived = useMemo(
    () => deriveDock(pathname, location.search as Record<string, unknown>, persona, counts, { allowed, hideTabBar }),
    [pathname, location.search, persona, counts, allowed, hideTabBar],
  )
  const model = useMemo<DockModel>(() => (selecting && derived.level !== 'hidden' ? { level: 'pushed', parent: pathname } : derived), [selecting, derived, pathname])
  // Only a dock with a place to keep condenses; a pushed screen never does (§4.3).
  const keeps = model.level === 'portal' || ((model.level === 'root' || model.level === 'module') && model.activeId !== null)
  const condensed = useShellScroll((s) => s.condensed) && keeps
  const tapAllowed = useCallback(() => dockTapAllowed(performance.now(), shellScroll.lastScrollAt()), [])
  const row = useRef<HTMLDivElement>(null)
  useShellScrollPart('dock', row, model.level !== 'hidden')
  const look = useShellScroll((s) => s.dockLook)
  const frost = useShellScroll((s) => s.dockFrost)
  const searchAvailable = useSearchAvailable()
  const placesKey = model.level === 'root' || model.level === 'module' ? model.places.map((p) => p.id).join() : ''
  const fit = useDockFit(row, device, `${model.level}|${placesKey}|${i18n.language}|${searchAvailable}`)
  // One account sheet on every level, hidden dock included: a module's set-up row and a setup
  // page's "‹ Account" open it through the account sheet channel where no circle shows (#760).
  const [accountOpen, setAccountOpen] = useState(false)
  const account = useMemo<AccountControl>(() => ({ open: accountOpen, onOpen: () => setAccountOpen(true) }), [accountOpen])
  const sheet = user ? (
    <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} placement={device === 'ipad' ? 'ipad' : 'phone'} label={t('userMenu.label', { name: user.displayName || user.name })} />
  ) : null

  if (model.level === 'hidden') return sheet

  const views = (places: DockPlace[]): TabView[] =>
    places.map((p) => ({ id: p.id, href: p.href, icon: p.icon, glyph: p.glyph, label: t(`phoneTabs.${p.labelKey}`), badge: p.badge }))

  return (
    <div
      ref={row}
      data-dock={model.level}
      data-device={device}
      data-condensed={condensed || undefined}
      className={cn('ef-dock', fit && `dk-${fit}`, look && `ef-look-${look}`, frost && 'ef-frost')}
    >
      {model.level === 'root' && (
        <>
          <Capsule label={t('tabBar.label')} tabs={views(model.places)} activeId={model.activeId} tapAllowed={tapAllowed} />
          <SearchCircle />
          <MeCircle open={account.open} onOpen={account.onOpen} />
        </>
      )}
      {model.level === 'module' && (
        <>
          <TodayCircle switcher={model.switcher} />
          <Capsule label={t('dock.sections', { module: t(`phoneTabs.${model.module}`) })} tabs={views(model.places)} activeId={model.activeId} tapAllowed={tapAllowed} />
          <SearchCircle />
          {device === 'ipad' && <MeCircle open={account.open} onOpen={account.onOpen} />}
        </>
      )}
      {model.level === 'pushed' && <PushedDock parent={model.parent} />}
      {model.level === 'portal' && <PortalDock pathname={pathname} tapAllowed={tapAllowed} account={account} />}
      {sheet}
    </div>
  )
}
