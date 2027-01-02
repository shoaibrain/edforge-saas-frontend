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
import { useAssigned } from '../../config/place-assignments'
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { ChevronLeft, Pencil, Plus, Search, X, type LucideIcon } from 'lucide-react'
import './dock.css'
import { Avatar, PlaceGlyph, cn, shellScroll, useShellScroll, useShellScrollPart, type PlaceGlyphId, type TopBarBack } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { PhoneChrome, PhoneChromeAction } from '@edforge/config/phone-chrome'
import { returnToAccount } from '@edforge/config/account-sheet'
import { getDockPlace, setDockOwnsBack, setDockOwnsSearch, useDockPlaceValue, type DockBack, type DockJobAction, type DockPlace as PagePlace } from '@edforge/config/dock-place'
import { dockFor, fillJob } from '@edforge/config/dock'
import { isSearchAvailable, openSearch, subscribeSearch } from '@edforge/config/search-channel'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { usePhoneChrome } from '../../hooks/usePhoneChrome'
import { useDockCounts } from '../../hooks/useDockCounts'
import { useV2Needs } from '../../hooks/useV2Needs'
import { useBadgeWords } from '../../hooks/useNavBadges'
import { useCurrentUserAvatar } from '../../hooks/useCurrentUserAvatar'
import { preloadFor } from '../../hooks/useTabLayout'
import { DOCK_HOLD_MS, dockTapAllowed } from '../../lib/tab-bar'
import { deriveDock, deriveDockV2, dockDrawsStaffCount, dockNavGroups, placeAt, familyParent, pushedFor, pushedParentV2, type DockModel, type DockPlace } from '../../lib/phone-dock'
import { routeOnUat, v2FrameOn, v2NavGroups, v2Role, visitedModule, type V2Role } from '../../config/nav-v2'
import { contextDock, type ContextBase, type ContextDock } from '../../lib/phone-context-dock'
import { phonePersona, portalPersona } from '../../lib/phone-persona'
import { PORTAL_PLACES, placeOwning, portalNavGroups } from '../../lib/persona-places'
import type { NavItemGroup } from '../../config/sidebar-modules'
import { goBackRows, pageTrail, usePageTrail } from '../../lib/page-trail'
import { AccountSheet } from './AccountSheet'
import { DockMore } from './DockMore'
import { DockFind } from './DockFind'
import { GoCard, type GoRow, type GoSection } from './DockGo'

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

function noop() {}

type DockFit = '' | 'tight' | 'fold'

/**
 * fitDock (DK-13): on a phone, the row tightens when the whole row (both
 * ends, not only the capsule) runs past the screen, and folds its words when
 * tight is not enough. Measured at rest with transitions off, on load,
 * resize and whenever the places, the language or the text size change; never
 * on scroll. The ruler is a hidden word: only a new text size resizes it.
 */
function useDockFit(row: RefObject<HTMLDivElement | null>, ruler: RefObject<HTMLSpanElement | null>, device: DockDevice, key: string): DockFit {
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
    const text = new ResizeObserver(measure)
    if (ruler.current) text.observe(ruler.current)
    return () => {
      window.removeEventListener('resize', measure)
      text.disconnect()
    }
  }, [measure, ruler])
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

function PlaceMark({ glyph, icon: Icon, on }: { glyph?: PlaceGlyphId; icon: LucideIcon; on: boolean }) {
  return glyph ? <PlaceGlyph id={glyph} on={on} /> : <Icon aria-hidden="true" strokeWidth={on ? 2.1 : 1.75} />
}

function DockTab({ tab, active, onPress, onHold }: {
  tab: TabView
  active: boolean
  onPress: (e: MouseEvent<HTMLAnchorElement>) => void
  /** Today in the role's own dock: hold it, or press the up arrow, to go anywhere (kit `openGo`). */
  onHold?: () => void
}) {
  const { t } = useTranslation('nav')
  const words = useBadgeWords()
  const label = tab.badge > 0 ? words.label(tab.label, tab.badge) : undefined
  const hold = useHold(onHold ?? noop)
  const hintId = useId()
  return (
    <>
    <Link
      to={tab.href}
      // The dock picks the active place itself; exact keeps the router from also marking Overview on every module page.
      activeOptions={{ exact: true }}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      draggable={false}
      data-dock-tab={tab.id}
      aria-describedby={onHold ? hintId : undefined}
      onPointerDown={() => {
        preloadFor(tab.href)
        if (onHold) hold.start()
      }}
      onPointerUp={onHold ? hold.end : undefined}
      onPointerLeave={onHold ? hold.end : undefined}
      onPointerCancel={onHold ? hold.end : undefined}
      onContextMenu={(e) => {
        noMenu(e)
        onHold?.()
      }}
      onKeyDown={(e) => {
        if (onHold && e.key === 'ArrowUp') {
          e.preventDefault()
          onHold()
        }
      }}
      onFocus={() => preloadFor(tab.href)}
      onClick={(e) => {
        if (onHold && hold.swallow()) {
          e.preventDefault()
          return
        }
        onPress(e)
      }}
      className={cn('ef-dock-tab', FOCUS)}
    >
      <PlaceMark glyph={tab.glyph} icon={tab.icon} on={active} />
      <span className="ef-dock-name" data-dock-name="">
        {tab.label}
      </span>
      {/* A real space, so the visible text reads "Academics 6" like the name (WCAG 2.5.3). */}
      {tab.badge > 0 && ' '}
      {tab.badge > 0 && (
        <span aria-hidden="true" data-dock-badge="" className="ef-dock-badge">
          {words.figure(tab.badge)}
        </span>
      )}
    </Link>
    {onHold && (
      <span id={hintId} hidden>
        {t('dock.todayHint')}
      </span>
    )}
    </>
  )
}

/** The capsule of places: the persona's (Level 1) or a module's four (Level 2). */
function Capsule({ label, tabs, activeId, tapAllowed, onHoldToday, children }: {
  label: string
  tabs: TabView[]
  activeId: string | null
  tapAllowed: () => boolean
  /** The role's own dock in the v2 frame: holding its Today opens Go to. */
  onHoldToday?: () => void
  children?: ReactNode
}) {
  const press = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!tapAllowed()) e.preventDefault()
  }
  return (
    <div role="group" aria-label={label} data-dock-part="" className="ef-dock-cap ef-glass-clear">
      {tabs.map((tab) => (
        <DockTab key={tab.id} tab={tab} active={tab.id === activeId} onPress={press} onHold={tab.id === 'today' ? onHoldToday : undefined} />
      ))}
      {children}
    </div>
  )
}

/** On a list with its own search, the circle opens that field in the dock instead of the search surface. */
const ListSearch = createContext<{ placeholder: string; open: () => void } | null>(null)

/** Search, at the trailing end of the row before you (DK-13). Drawn once there is something for it to open. */
function SearchCircle({ label }: { label?: string }) {
  const { t } = useTranslation('nav')
  const available = useSearchAvailable()
  const list = useContext(ListSearch)
  if (!available && !list) return null
  return (
    <button
      type="button"
      data-dock-part=""
      data-dock-search=""
      data-dock-find={list ? '' : undefined}
      aria-label={list?.placeholder || label || t('dock.search')}
      aria-haspopup={list ? undefined : 'dialog'}
      aria-keyshortcuts={list ? undefined : 'Meta+K Control+K /'}
      onClick={() => (list ? list.open() : openSearch())}
      className={CIRCLE}
    >
      <Search aria-hidden="true" strokeWidth={1.75} />
    </button>
  )
}

/** You: the account circle, always the signed-in person, never another action (R-28, DK-10). */
function MeCircle({ open, onOpen, roomy }: { open: boolean; onOpen: () => void; roomy?: boolean }) {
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
      // On an iPad held upright you give way to the page's job (kit dk-meroom).
      data-dock-roomy={roomy || undefined}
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
function TodayCircle({ switcher, to = '/home', go, device = 'phone' }: {
  switcher: DockPlace[]
  to?: string
  /** The v2 frame: holding Today opens the Go to card (kit `openGo`) instead of the old area switch. */
  go?: GoSection[] | null
  device?: DockDevice
}) {
  const { t } = useTranslation('nav')
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const hintId = useId()
  const openMenu = useCallback(() => setOpen(true), [])
  const hold = useHold(openMenu)
  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) button.current?.focus()
  }, [])

  useEffect(() => {
    // The Go to card has its own scrim; only the old area switch closes on a press outside it.
    if (!open || go) return
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open, go])

  return (
    <div ref={box} data-dock-part="" className="relative flex-none">
      <button
        ref={button}
        type="button"
        data-dock-home=""
        aria-label={t('phoneTabs.today')}
        aria-describedby={hintId}
        aria-haspopup={go ? 'dialog' : 'menu'}
        aria-expanded={open}
        aria-keyshortcuts="ArrowUp"
        onPointerDown={hold.start}
        onPointerUp={hold.end}
        onPointerLeave={hold.end}
        onPointerCancel={hold.end}
        onContextMenu={(e) => {
          noMenu(e)
          if (go) setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
          }
        }}
        onClick={() => {
          if (hold.swallow()) return
          if (open) close(false)
          else void navigate({ to })
        }}
        className={CIRCLE}
      >
        <PlaceGlyph id="today" />
      </button>
      {/* aria-description is not read everywhere yet; a described-by line is. */}
      <span id={hintId} hidden>
        {t('dock.leadHint')}
      </span>
      {open && go && go.some((section) => section.rows.length > 0) && <GoCard title={t('dock.switcher')} sections={go} device={device} onClose={close} />}
      {open && !go && switcher.length > 0 && <Switcher places={switcher} label={t('dock.switcher')} onClose={() => close(true)} />}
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
/** A pushed screen's way back: on the account sheet's trip the opener with the sheet again (issue 760), else back, else its parent. */
function useGoBack(parent: string | null): () => void {
  const router = useRouter()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  return useCallback(() => {
    if (returnToAccount(pathname)) return
    if (router.history.canGoBack()) router.history.back()
    else if (parent) void navigate({ to: parent })
  }, [router, navigate, pathname, parent])
}

/**
 * A pushed screen's way back: the page's own words when its frame names them,
 * else the place the route returns to (the dock's pushed level), in that place's name.
 */
export function usePushedBack(chrome: PhoneChrome | null): TopBarBack | undefined {
  const { t } = useTranslation('nav')
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = phonePersona(user, schoolId)
  // The head must not offer a way back over a place the v2 dock already shows.
  useAssigned()
  const routeParent = v2FrameOn() && v2Role(user, schoolId) ? pushedParentV2(pathname) : pushedFor(pathname, persona)
  const parent = familyParent(routeParent, !!portalPersona(user, schoolId))
  const goBack = useGoBack(parent)
  const own = chrome?.chrome === 'pushed' || chrome?.taskDone ? chrome.pageBack : undefined
  if (own) return own
  if (!parent) return undefined
  const place = placeAt(parent, persona)
  const named = parent === '/settings' ? t('settings') : parent === '/home' ? t('phoneTabs.today') : t('dock.back')
  return { label: place ? t(`phoneTabs.${place.labelKey}`) : named, onPress: goBack }
}

function PushedDock({ parent, device }: { parent: string; device: DockDevice }) {
  const { t } = useTranslation('nav')
  const chrome = usePhoneChrome()
  const framed = chrome?.chrome === 'pushed' || !!chrome?.back
  const primary = framed ? chrome.primaryAction : undefined
  const secondary = framed ? chrome.secondaryAction : undefined
  const instead = framed ? chrome.back : undefined
  const back = useGoBack(parent)
  return (
    <>
      {/* The iPad's head carries "‹ Students" (kit `ipadHead()`), so its dock holds only the screen's actions. */}
      {!framed && device === 'phone' && (
        <button type="button" data-dock-part="" aria-label={t('dock.back')} onClick={back} className={CIRCLE}>
          <ChevronLeft aria-hidden="true" strokeWidth={2} />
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

/** Students and parents: their own places, search and you, in the same glass row (ds ROOT.parent). */
function PortalDock({ pathname, tapAllowed, account }: { pathname: string; tapAllowed: () => boolean; account: AccountControl }) {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = portalPersona(user, schoolId)
  const groups = useSecureNavGroups(persona ? portalNavGroups(persona) : NO_GROUPS)
  const tabs = useMemo<TabView[]>(() => {
    if (!persona) return []
    const allowed = new Set(groups.flatMap((g) => g.items.map((item) => item.id)))
    return PORTAL_PLACES[persona]
      .filter((p) => allowed.has(p.id))
      .map((p) => ({ id: p.id, href: p.href, icon: p.icon, glyph: p.glyph, label: t(`phoneTabs.${p.labelKey}`), badge: 0 }))
  }, [persona, groups, t])
  const activeId = placeOwning(pathname, tabs)?.id ?? null
  return (
    <>
      {tabs.length > 0 && <Capsule label={t('tabBar.label')} tabs={tabs} activeId={activeId} tapAllowed={tapAllowed} />}
      <SearchCircle />
      <MeCircle open={account.open} onOpen={account.onOpen} />
    </>
  )
}

/** R-9: the vice principal never gets a money job. dock.json is the test: a job it does not give them is not drawn. Their own page (`self`: My leave) is no school job. */
function heldToRules(place: PagePlace, role: V2Role, device: DockDevice): PagePlace {
  if (role !== 'vice-principal' || !place.jobs || place.shape === 'task' || place.self) return place
  const slots = dockFor({ shape: place.shape, kind: place.kind, role: 'vice-principal', device, state: place.state })
  if (!slots) return place
  const theirs = new Set(slots.flatMap((slot) => (slot.type === 'job' ? [slot.job] : [])))
  return { ...place, jobs: Object.fromEntries(Object.entries(place.jobs).filter(([words]) => theirs.has(words))) }
}

function contextBase(model: DockModel): ContextBase {
  if (model.level === 'root' || model.level === 'module') return { kind: model.level, activeId: model.activeId, first: model.places[0]?.id ?? null }
  return { kind: 'none', activeId: null, first: null }
}

/** Back, named with where it goes ("Back to Students"); on an iPad its words show beside the chevron. Cancel, Close and Leave for now draw an ✕. */
function BackLead({ back, close, today, device }: { back: DockBack | null; close: boolean; today: string | null; device: DockDevice }) {
  const { t } = useTranslation('nav')
  const navigate = useNavigate()
  const router = useRouter()
  const goBack = useGoBack(null)
  const button = useRef<HTMLButtonElement>(null)
  const hintId = useId()
  const [card, setCard] = useState<GoRow[] | null>(null)
  const words = back?.label
  const name = close && words ? words : words ? t('dock.backTo', { place: words }) : t('dock.back')
  const onClick = () => {
    if (back?.onPress) back.onPress()
    else if (back?.href) void navigate({ href: back.href })
    else goBack()
  }
  // Hold Back (or press the up arrow): Go back to, Today first and the page Back opens last (kit `openTrail`).
  const openTrail = () => {
    const todayWord = t('phoneTabs.today')
    const rows = goBackRows(pageTrail(), words ?? t('dock.back'), todayWord, !!today)
    setCard(
      rows.map((row, i) => ({
        key: `${i}-${row.label}`,
        label: row.label,
        onSelect: () => {
          if (row.back) onClick()
          else if (row.today && today) void navigate({ to: today })
          else if (row.href) router.history.push(row.href)
        },
      })),
    )
  }
  const hold = useHold(close ? noop : openTrail)
  return (
    <>
      <button
        ref={button}
        type="button"
        data-dock-part=""
        data-dock-back=""
        data-close={close || undefined}
        aria-label={name}
        aria-describedby={close ? undefined : hintId}
        aria-keyshortcuts={close ? undefined : 'ArrowUp'}
        onPointerDown={close ? undefined : hold.start}
        onPointerUp={close ? undefined : hold.end}
        onPointerLeave={close ? undefined : hold.end}
        onPointerCancel={close ? undefined : hold.end}
        onContextMenu={(e) => {
          noMenu(e)
          if (!close) openTrail()
        }}
        onKeyDown={(e) => {
          if (!close && e.key === 'ArrowUp') {
            e.preventDefault()
            openTrail()
          }
        }}
        onClick={() => {
          if (hold.swallow()) return
          onClick()
        }}
        className={cn(CIRCLE, 'ef-dk-lead')}
      >
        {close ? <X aria-hidden="true" strokeWidth={2} /> : <ChevronLeft aria-hidden="true" strokeWidth={2} />}
        {words && (
          <span aria-hidden="true" className="ef-dk-nm">
            {words}
          </span>
        )}
        {!close && (
          <span id={hintId} hidden>
            {t('dock.backHint')}
          </span>
        )}
      </button>
      {card && (
        <GoCard
          title={t('dock.goBackTo')}
          sections={[{ rows: card }]}
          device={device}
          onClose={(refocus) => {
            setCard(null)
            if (refocus) button.current?.focus()
          }}
        />
      )}
    </>
  )
}

/**
 * Today without a long press: VoiceOver, Switch Control and the keyboard find it right after Back;
 * nothing shows until it has focus (kit `skipToday`, `.dk-skip`).
 */
function GoToToday({ to }: { to: string }) {
  const { t } = useTranslation('nav')
  const navigate = useNavigate()
  return (
    <button type="button" data-dock-skip="" onClick={() => void navigate({ to })} className="ef-dk-skip">
      {t('dock.goToday')}
    </button>
  )
}

/** Back says where it goes; Go to Today follows it unless Back already goes there or the role has no Today. */
function BackThenToday({ back, close, today, device }: { back: DockBack | null; close: boolean; today: string | null; device: DockDevice }) {
  return (
    <>
      <BackLead back={back} close={close} today={today} device={device} />
      {today && !close && back?.label !== 'Today' && <GoToToday to={today} />}
    </>
  )
}

/**
 * The v2 frame's pushed screen (design 2.0.2): Back leads, then the screen's own buttons, or Search when it
 * has none, on a phone and an iPad alike. (A list choosing rows keeps the old pushed dock: Done and its action.)
 */
function V2PushedDock({ today, device }: { today: string | null; device: DockDevice }) {
  const chrome = usePhoneChrome()
  const back = usePushedBack(chrome)
  const framed = chrome?.chrome === 'pushed'
  const primary = framed ? chrome.primaryAction : undefined
  const secondary = framed ? chrome.secondaryAction : undefined
  return (
    <>
      <BackThenToday back={back ? { label: back.label, href: back.href, onPress: back.onPress } : null} close={false} today={today} device={device} />
      {primary || secondary ? (
        <div data-dock-part="" data-dock-group="" data-one={!(primary && secondary) || undefined} className="ef-dock-act ef-glass-clear">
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
      ) : (
        <SearchCircle />
      )}
    </>
  )
}

function JobGlyph({ action, device }: { action: DockJobAction; device: DockDevice }) {
  const Icon = action.icon
  // The pill keeps the glyph of the page's own button (kit `pill`): an iPad's always has one, a phone's only where it is drawn.
  return Icon && (device === 'ipad' || action.phoneGlyph) ? <Icon aria-hidden="true" /> : null
}

/** The pieces a list or a record lays in the dock (lib/phone-context-dock), drawn in order. */
function ContextPieces({ dock, place, model, device, tapAllowed, account, today, skipTo, go, onHoldToday }: {
  dock: ContextDock
  place: PagePlace
  model: DockModel
  device: DockDevice
  tapAllowed: () => boolean
  account: AccountControl
  today: string
  /** The role's Today, for Go to Today after Back; null when the role has none. */
  skipTo: string | null
  /** What holding Today lists (kit `openGo`). */
  go: GoSection[] | null
  /** Your own places' Today tab: hold it for Go to. */
  onHoldToday?: () => void
}) {
  const { t } = useTranslation('nav')
  const words = (job: string) => fillJob(job, place.values)
  const places = model.level === 'root' || model.level === 'module' ? model : null
  return (
    <>
      {dock.pieces.map((piece) => {
        switch (piece.kind) {
          case 'today':
            return <TodayCircle key="today" switcher={model.level === 'module' ? model.switcher : []} to={today} go={go} device={device} />
          case 'back':
            return <BackThenToday key="back" back={piece.back} close={piece.close} today={skipTo} device={device} />
          case 'tabs':
            return places ? (
              <Capsule
                key="tabs"
                label={places.level === 'module' ? t(`phoneTabs.${places.module}`) : t('tabBar.label')}
                tabs={places.places.map((p) => ({ id: p.id, href: p.href, icon: p.icon, glyph: p.glyph, label: t(`phoneTabs.${p.labelKey}`), badge: p.badge }))}
                activeId={places.activeId}
                tapAllowed={tapAllowed}
                onHoldToday={places.level === 'root' ? onHoldToday : undefined}
              />
            ) : null
          case 'pill': {
            const action = place.jobs?.[piece.job]
            if (!action) return null
            return (
              <div key="pill" data-dock-part="" data-quiet={piece.quiet || undefined} className={cn('ef-dk-pill', piece.quiet && 'ef-glass-clear')}>
                <button type="button" data-dock-job="" disabled={action.enabled === false} onClick={action.onPress} className={cn('ef-dk-job', FOCUS)}>
                  <JobGlyph action={action} device={device} />
                  <span>{action.label ?? words(piece.job)}</span>
                </button>
              </div>
            )
          }
          case 'group':
            return (
              <div key="group" data-dock-part="" data-dock-group="" data-one={piece.jobs.length === 1 || undefined} className="ef-dock-act ef-glass-clear">
                {piece.jobs.map(({ job, filled }) => {
                  const action = place.jobs?.[job]
                  if (!action) return null
                  return (
                    <button key={job} type="button" data-dock-job="" data-filled={filled || undefined} disabled={action.enabled === false} onClick={action.onPress} className={cn('ef-dock-btn', FOCUS)}>
                      <JobGlyph action={action} device={device} />
                      <span>{action.label ?? words(job)}</span>
                    </button>
                  )
                })}
              </div>
            )
          case 'round': {
            const action = place.jobs?.[piece.job]
            if (!action) return null
            const Icon = piece.raised ? Plus : action.icon ?? (piece.glyph === 'plus' ? Plus : Pencil)
            return (
              <button
                key="round"
                type="button"
                data-dock-part=""
                data-dock-round=""
                data-tint={piece.tint || undefined}
                data-dock-raised={piece.raised || undefined}
                aria-label={action.label ?? words(piece.job)}
                disabled={action.enabled === false}
                onClick={action.onPress}
                className={cn(piece.tint ? cn('ef-dock-circ ef-dk-tint', FOCUS) : CIRCLE, piece.raised && 'ef-dk-raised')}
              >
                <Icon aria-hidden="true" strokeWidth={1.75} />
              </button>
            )
          }
          case 'more':
            return <DockMore key="more" items={place.more ?? []} look={place.moreLook} />
          case 'search':
            return <SearchCircle key="search" label={place.searchLabel} />
          case 'me':
            return <MeCircle key="me" open={account.open} onOpen={account.onOpen} roomy={piece.roomy} />
        }
      })}
    </>
  )
}

const BOX_SCRIMS = '.ef-sheet-scrim, [data-account-scrim]'

/**
 * A box or sheet's scrim lies over the dock in the light theme, so the dock takes the dark look of what
 * covers it, as the design draws it. The scroll owner can't see this: the dim is the scrim's own layer,
 * and opening a box scrolls nothing.
 */
function useBehindBox(): boolean {
  const [behind, setBehind] = useState(false)
  useEffect(() => {
    const read = () => {
      const root = document.documentElement
      const theme = root.getAttribute('data-theme') ?? (root.classList.contains('dark') ? 'dark' : 'light')
      setBehind(theme === 'light' && !!document.querySelector(BOX_SCRIMS))
    }
    read()
    const boxes = new MutationObserver(read)
    boxes.observe(document.body, { childList: true, subtree: true })
    return () => boxes.disconnect()
  }, [])
  return behind
}

export function Dock({ device, onFinding }: {
  device: DockDevice
  /** True while a list's search field is open in the dock: the shell keeps the dock up over the keyboard. */
  onFinding?: (finding: boolean) => void
}) {
  const { t, i18n } = useTranslation('nav')
  const navigate = useNavigate()
  const [goOpen, setGoOpen] = useState(false)
  const location = useRouterState({ select: (s) => s.location })
  const pathname = location.pathname
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = phonePersona(user, schoolId)
  // The v2 frame: every role's places from the design, Calendar in each (config/nav-v2).
  useAssigned()
  const role = v2FrameOn() ? v2Role(user, schoolId) : null
  const groups = useSecureNavGroups(!role && persona ? dockNavGroups(persona) : NO_GROUPS)
  const allowed = useMemo(() => new Set(groups.flatMap((g) => g.items.map((item) => item.id))), [groups])
  const chrome = usePhoneChrome()
  const hideTabBar = chrome?.hideTabBar
  const staffDrawn = useMemo(
    () => !role && dockDrawsStaffCount(pathname, location.search as Record<string, unknown>, persona, { allowed, hideTabBar }),
    [role, pathname, location.search, persona, allowed, hideTabBar],
  )
  const counts = useDockCounts(role ? null : persona, allowed, { cacheOnly: !staffDrawn })
  const visiting = role ? visitedModule(pathname, role)?.module : undefined
  const v2Groups = useSecureNavGroups(role ? v2NavGroups(role, visiting) : NO_GROUPS)
  const v2Allowed = useMemo(() => new Set(v2Groups.flatMap((g) => g.items.map((item) => item.id))), [v2Groups])
  const needs = useV2Needs(role, v2Allowed.has('people'))
  // A list in selection mode turns any level's dock into Done plus its action (DT-4), on a root screen too.
  const selecting = !!chrome?.back
  const derived = useMemo(
    () =>
      role
        ? deriveDockV2(pathname, location.search as Record<string, unknown>, role, needs, { allowed: v2Allowed, hideTabBar })
        : deriveDock(pathname, location.search as Record<string, unknown>, persona, counts, { allowed, hideTabBar }),
    [pathname, location.search, role, persona, needs, counts, allowed, v2Allowed, hideTabBar],
  )
  // In the v2 frame a page that says it is pushed, with its way back, is a pushed screen on any route (design 2.0.2).
  const pagePushed = !!role && chrome?.chrome === 'pushed' && !!chrome.pageBack
  const family = !!portalPersona(user, schoolId)
  const model = useMemo<DockModel>(() => {
    if (derived.level !== 'hidden' && (selecting || (pagePushed && derived.level !== 'pushed'))) return { level: 'pushed', parent: pathname }
    return derived.level === 'pushed' ? { level: 'pushed', parent: familyParent(derived.parent, family)! } : derived
  }, [selecting, pagePushed, derived, pathname, family])
  // A v2 list or record lays its own pieces in the dock (DK-16); a page that says nothing keeps the places dock.
  const page = useDockPlaceValue()
  const place = useMemo(() => (role && page && page.shape !== 'task' ? heldToRules(page, role, device) : null), [role, page, device])
  // The pieces the page's list or record lays in the dock; a list choosing rows sets them aside for Done and its action.
  const idle = useMemo(() => (place && derived.level !== 'hidden' ? contextDock(device, contextBase(derived), place) : null), [place, derived, device])
  const ctx = selecting ? null : idle
  // A list's own search (DK-13): the circle opens its field in the dock. A list choosing rows has no circle.
  const find = selecting ? undefined : place?.find
  const hasFind = !!find
  // A search already in the address (a reload, a shared link) opens its field, so the narrowed list says why.
  const [asked, setAsked] = useState<false | 'tap' | 'address'>(false)
  const finding = !!asked && hasFind
  useLayoutEffect(() => setAsked(getDockPlace()?.find?.value ? 'address' : false), [pathname, hasFind])
  useLayoutEffect(() => {
    onFinding?.(finding)
    return () => onFinding?.(false)
  }, [finding, onFinding])
  // A pushed screen never condenses (§4.3). In the v2 frame every places dock does, lit or not (DK-4; the
  // kit pins only a page's own dock); the old frame keeps a dock with nothing lit at rest.
  const keeps = model.level === 'portal' || ((model.level === 'root' || model.level === 'module') && (!!role || model.activeId !== null))
  // A list or record dock stays as it is while the page scrolls (kit: a dock the page made is pinned).
  const condensed = useShellScroll((s) => s.condensed) && keeps && !ctx
  const tapAllowed = useCallback(() => dockTapAllowed(performance.now(), shellScroll.lastScrollAt()), [])
  const row = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLSpanElement>(null)
  useShellScrollPart('dock', row, model.level !== 'hidden')
  const look = useShellScroll((s) => s.dockLook)
  const frost = useShellScroll((s) => s.dockFrost)
  const behindBox = useBehindBox()
  const searchAvailable = useSearchAvailable()
  // While the dock's search circle is on screen it is the page's search, so a list draws no field of its
  // own (DK-13; the design's phone and iPad lists have none). A list choosing rows keeps it: the circle
  // comes back with its dock. Set before paint, so a list never shows its field for a frame.
  const ownsSearch = (searchAvailable || hasFind) && (idle ? idle.pieces.some((p) => p.kind === 'search') : derived.level === 'root' || derived.level === 'module' || derived.level === 'portal')
  useLayoutEffect(() => setDockOwnsSearch(ownsSearch), [ownsSearch])
  useLayoutEffect(() => () => setDockOwnsSearch(false), [])
  // In the v2 frame a page with Back carries it in the dock, so no bar draws one too (design 2.0.2).
  // The v2 frame's pushed screen is the kit's context dock too: Back, then its buttons or Search.
  const pushedCtx = !!role && !ctx && model.level === 'pushed' && !selecting
  const pushedJobs = chrome?.chrome === 'pushed' && !!(chrome.primaryAction || chrome.secondaryAction)
  const ownsBack = !!role && (ctx ? ctx.pieces.some((p) => p.kind === 'back') : pushedCtx)
  useLayoutEffect(() => setDockOwnsBack(ownsBack), [ownsBack])
  useLayoutEffect(() => () => setDockOwnsBack(false), [])
  const todayRoute = role ? routeOnUat('today', role) : null
  // The pages you came through, for holding Back (design 2.0.2).
  usePageTrail(location.href, todayRoute)
  // Hold Today (kit `openGo`): the area's places, then every place; on your own dock, one list with where you are ticked.
  const go = useMemo<GoSection[] | null>(() => {
    if (!role) return null
    const row = (p: DockPlace, on: boolean): GoRow => ({ key: p.id, label: t(`phoneTabs.${p.labelKey}`), on, onSelect: () => void navigate({ to: p.href }) })
    if (derived.level === 'module')
      return [
        { rows: derived.places.map((p) => row(p, p.id === derived.activeId)) },
        { heading: t('dock.everywhere'), rows: derived.switcher.map((p) => row(p, false)) },
      ]
    if (derived.level === 'root') return [{ rows: (derived.goTo ?? []).map((p) => row(p, p.id === derived.activeId)) }]
    return null
  }, [role, derived, t, navigate])
  const holdToday = useCallback(() => setGoOpen(true), [])
  const placesKey = `${model.level === 'root' || model.level === 'module' ? model.places.map((p) => p.id).join() : ''}|${ctx ? ctx.pieces.map((p) => p.kind).join() : ''}`
  const fit = useDockFit(row, ruler, device, `${model.level}|${placesKey}|${i18n.language}|${searchAvailable}`)
  // One account sheet on every level, hidden dock included: a module's set-up row and a setup
  // page's "‹ Account" open it through the account sheet channel where no circle shows (#760).
  const [accountOpen, setAccountOpen] = useState(false)
  const account = useMemo<AccountControl>(() => ({ open: accountOpen, onOpen: () => setAccountOpen(true) }), [accountOpen])
  const sheet = user ? (
    <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} placement={device === 'ipad' ? 'ipad' : 'phone'} label={t('userMenu.label', { name: user.displayName || user.name })} />
  ) : null

  if (model.level === 'hidden') return sheet

  // The page's handlers are read when used: a place that draws the same is swapped in without a redraw.
  const listSearch = find ? { placeholder: find.placeholder, open: () => flushSync(() => setAsked('tap')) } : null
  const stopFinding = () => {
    getDockPlace()?.find?.onChange('')
    flushSync(() => setAsked(false))
    row.current?.querySelector<HTMLElement>('[data-dock-find]')?.focus()
  }

  const views = (places: DockPlace[]): TabView[] =>
    places.map((p) => ({ id: p.id, href: p.href, icon: p.icon, glyph: p.glyph, label: t(`phoneTabs.${p.labelKey}`), badge: p.badge }))

  return (
    <ListSearch.Provider value={listSearch}>
      {/* The bottom scroll edge the dock stands on (BB-1..BB-3); the v2 frame draws it. */}
      {role && <div aria-hidden="true" data-dock-edge="" data-condensed={condensed || undefined} />}
      <div
        ref={row}
        role="navigation"
        aria-label={t('dock.main')}
        data-dock={ctx || pushedCtx ? 'context' : model.level}
        data-device={device}
        data-condensed={condensed || undefined}
        data-ends={ctx?.ends || (pushedCtx && !pushedJobs) || undefined}
        data-under={finding || undefined}
        inert={finding}
        className={cn('ef-dock', fit && 'dk-tight', fit === 'fold' && 'dk-fold', behindBox ? 'ef-look-dark ef-frost' : [look && `ef-look-${look}`, frost && 'ef-frost'])}
      >
        {ctx && place && (
          <ContextPieces dock={ctx} place={place} model={model} device={device} tapAllowed={tapAllowed} account={account} today={todayRoute || '/home'} skipTo={todayRoute} go={go} onHoldToday={go ? holdToday : undefined} />
        )}
        {!ctx && model.level === 'root' && (
          <>
            <Capsule label={t('tabBar.label')} tabs={views(model.places)} activeId={model.activeId} tapAllowed={tapAllowed} onHoldToday={go ? holdToday : undefined} />
            <SearchCircle label={place?.searchLabel} />
            <MeCircle open={account.open} onOpen={account.onOpen} />
          </>
        )}
        {!ctx && model.level === 'module' && (
          <>
            <TodayCircle switcher={model.switcher} go={go} device={device} />
            <Capsule label={t(`phoneTabs.${model.module}`)} tabs={views(model.places)} activeId={model.activeId} tapAllowed={tapAllowed} />
            <SearchCircle label={place?.searchLabel} />
            {device === 'ipad' && <MeCircle open={account.open} onOpen={account.onOpen} />}
          </>
        )}
        {pushedCtx && <V2PushedDock today={todayRoute} device={device} />}
        {!ctx && !pushedCtx && model.level === 'pushed' && <PushedDock parent={model.parent} device={device} />}
        {!ctx && model.level === 'portal' && <PortalDock pathname={pathname} tapAllowed={tapAllowed} account={account} />}
        {sheet}
        {goOpen && go && (
          <GoCard
            title={t('dock.switcher')}
            sections={go}
            device={device}
            onClose={(refocus) => {
              setGoOpen(false)
              if (refocus) row.current?.querySelector<HTMLElement>('[data-dock-tab="today"]')?.focus()
            }}
          />
        )}
        <span ref={ruler} aria-hidden="true" className="ef-dock-ruler">Aa</span>
      </div>
      {finding && find && (
        <DockFind
          device={device}
          focus={asked === 'tap'}
          onStop={stopFinding}
          find={{
            ...find,
            onChange: (value) => getDockPlace()?.find?.onChange(value),
            wider: find.wider && { label: find.wider.label, onPress: () => getDockPlace()?.find?.wider?.onPress() },
          }}
        />
      )}
    </ListSearch.Provider>
  )
}
