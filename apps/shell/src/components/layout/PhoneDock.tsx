/**
 * The phone dock (#756 §4, boards D1 to D6 and D8): a floating glass capsule
 * over the content, in phone portrait only. Its level comes from
 * `deriveDock` (route, module, persona), never from history or usage:
 *
 * - Level 1: the persona's places and the account circle, which opens the
 *   account sheet.
 * - Level 2, inside a module (admin, principal): the lead circle back to
 *   Today (hold it for the module switcher) and the module's four places.
 * - Pushed: the lead circle goes back; the screen's primary action, and at
 *   most one secondary, come from the phone-chrome slot its page frame
 *   publishes.
 *
 * Icon-led: only the active place is named; press and hold names any other
 * (420 ms, gone 900 ms after release), and that press never navigates.
 * Scrolling the content down condenses the dock to the active place;
 * scrolling up or reaching the top brings it back (§4.3). Badges carry the
 * Needs you counts the shell already holds. Students and parents keep their
 * portal tabs in the same capsule until their own design round (P10).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Link, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { Check, ChevronLeft, MoreHorizontal, type LucideIcon } from 'lucide-react'
import { IconChip, Monogram, Sheet, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import type { PhoneChromeAction } from '@edforge/config/phone-chrome'
import { returnToAccount } from '@edforge/config/account-sheet'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useSecureNavGroups } from '../../hooks/useSecureNavItems'
import { usePhoneChrome } from '../../hooks/usePhoneChrome'
import { useDockCounts } from '../../hooks/useDockCounts'
import { preloadFor, useTabLayout } from '../../hooks/useTabLayout'
import { DOCK_HOLD_MS, DOCK_RESTORE_MS, MAX_TABS, dockTapAllowed, matchActiveTab, nextDockCondensed, showContextAction } from '../../lib/tab-bar'
import { SWITCHER_TONE, deriveDock, dockNavGroups, type DockModel, type DockPlace } from '../../lib/phone-dock'
import { phonePersona } from '../../lib/phone-persona'
import { monogramOf } from '../../lib/shell-people'
import type { NavItemGroup } from '../../config/sidebar-modules'
import { PhoneAccountSheet } from './PhoneAccountSheet'

const NO_GROUPS: NavItemGroup[] = []

interface AccountControl {
  open: boolean
  onOpen: () => void
}
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'
const CIRCLE = cn('ef-glass ef-glass-edge pointer-events-auto grid h-16 w-16 flex-none place-items-center rounded-full shadow-[var(--shadow-float)]', FOCUS)
/** No callout or text selection on a long press; the menu is suppressed per element. */
const PRESSABLE = 'touch-manipulation select-none [-webkit-touch-callout:none]'

/**
 * Condensed while the content scrolls down, full near the top, scrolling up,
 * or once the content has been still for a second. Tabs never move sideways.
 * `tapAllowed` is false until the content has been still for 120 ms, so a tap
 * that only stops a scroll never lands on a tab. A new route starts full.
 */
function useDockCondensed(enabled: boolean, route: string): { condensed: boolean; tapAllowed: () => boolean } {
  const [state, setState] = useState({ route, condensed: false })
  const lastScrollAt = useRef(Number.NEGATIVE_INFINITY)
  useEffect(() => {
    if (!enabled) return
    const pane = document.getElementById('main-content')
    if (!pane) return
    let last = pane.scrollTop
    let restore: number | undefined
    const onScroll = () => {
      lastScrollAt.current = performance.now()
      const top = pane.scrollTop
      const dy = top - last
      last = top
      setState((prev) => {
        const was = prev.route === route && prev.condensed
        const next = nextDockCondensed(was, top, dy)
        return prev.route === route && prev.condensed === next ? prev : { route, condensed: next }
      })
      window.clearTimeout(restore)
      restore = window.setTimeout(() => setState((prev) => (prev.condensed ? { route, condensed: false } : prev)), DOCK_RESTORE_MS)
    }
    pane.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(restore)
      pane.removeEventListener('scroll', onScroll)
    }
  }, [enabled, route])
  const tapAllowed = useCallback(() => dockTapAllowed(performance.now(), lastScrollAt.current), [])
  return { condensed: enabled && state.route === route && state.condensed, tapAllowed }
}

/**
 * Press and hold: `onHold` after 420 ms. The click that ends a hold is
 * swallowed (`swallow` returns true once for it), so the hold never navigates.
 */
function useHold(onHold: (id: string) => void, onRelease?: () => void) {
  const timer = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const start = useCallback(
    (id: string) => {
      fired.current = false
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        fired.current = true
        onHold(id)
      }, DOCK_HOLD_MS)
    },
    [onHold],
  )
  const end = useCallback(() => {
    window.clearTimeout(timer.current)
    if (fired.current) onRelease?.()
  }, [onRelease])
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

interface TabView {
  id: string
  href: string
  icon: LucideIcon
  label: string
  badge: number
}

function useBadgeText() {
  const { i18n } = useTranslation('nav')
  return useCallback((n: number) => (n > 99 ? `${localDigits(99, i18n.language)}+` : localDigits(n, i18n.language)), [i18n.language])
}

function DockTab({ tab, active, condensed, onPress }: {
  tab: TabView
  active: boolean
  condensed: boolean
  onPress: (e: MouseEvent<HTMLAnchorElement>) => void
}) {
  const { t, i18n } = useTranslation('nav')
  const badgeText = useBadgeText()
  const Icon = tab.icon
  const label = tab.badge > 0 ? t('dock.needYou', { label: tab.label, n: localDigits(tab.badge, i18n.language), count: tab.badge }) : tab.label
  const badge = tab.badge > 0 ? badgeText(tab.badge) : ''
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
      className={cn(
        'ef-dock-tab pointer-events-auto relative flex min-w-0 flex-1 basis-0 flex-col items-center justify-center rounded-[26px] no-underline active:bg-[rgb(var(--background-tertiary))]',
        PRESSABLE,
        FOCUS,
        condensed ? 'h-11.5' : 'h-14',
        active ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-secondary))]',
      )}
    >
      <span className="relative flex flex-none">
        <Icon aria-hidden="true" className="h-6 w-6" strokeWidth={active ? 2.3 : 1.9} />
        {tab.badge > 0 && (
          <span
            aria-hidden="true"
            data-dock-badge=""
            className={cn(
              'absolute -top-1.75 h-4.5 min-w-4.5 rounded-[9px] px-1.25 text-center text-xs font-bold leading-4.5 tabular-nums',
              // At the icon's corner; a three-figure "99+" ends at the tab's edge instead, so it never covers the next tab.
              badge.length > 2 ? '-right-2.75' : 'left-3.5',
              'bg-[rgb(var(--badge-bg))] text-[rgb(var(--text-on-accent))] ring-2 ring-[rgb(var(--background-secondary))]',
            )}
          >
            {badge}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        data-dock-name=""
        className={cn('ef-dock-label w-full truncate text-center text-xs leading-4 font-semibold', condensed ? 'max-h-0 opacity-0' : 'max-h-4 opacity-100')}
      >
        {tab.label}
      </span>
    </Link>
  )
}

/** The capsule of places: every tab named, equal widths, so none moves sideways when another becomes active or the dock condenses. */
function Capsule({ label, tabs, activeId, condensed, tapAllowed, children }: {
  label: string
  tabs: TabView[]
  activeId: string | null
  condensed: boolean
  tapAllowed: () => boolean
  children?: ReactNode
}) {
  const press = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!tapAllowed()) e.preventDefault()
  }

  return (
    <nav
      aria-label={label}
      data-condensed={condensed || undefined}
      className="ef-dock-capsule ef-glass ef-glass-edge pointer-events-auto flex min-w-0 flex-1 items-center gap-0.5 rounded-[30px] p-1 shadow-[var(--shadow-float)]"
    >
      {tabs.map((tab) => (
        <DockTab key={tab.id} tab={tab} active={tab.id === activeId} condensed={condensed} onPress={press} />
      ))}
      {children}
    </nav>
  )
}

/** The account circle: it opens the one account sheet the dock keeps mounted (see `PhoneDock`). */
function AccountCircle({ condensed, account }: { condensed: boolean; account: AccountControl }) {
  const { t } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const chrome = usePhoneChrome()
  const action = showContextAction(chrome) ? chrome?.primaryAction : undefined
  if (!user) return null
  if (action) {
    return (
      <div className="pointer-events-auto relative flex-none">
        <span aria-hidden="true" className="absolute bottom-[calc(100%+4px)] left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-semibold text-[rgb(var(--text-secondary))]">
          {action.label}
        </span>
        <button
          type="button"
          aria-label={action.label}
          disabled={action.enabled === false}
          data-dock-context=""
          onClick={action.onPress}
          className={cn(CIRCLE, 'h-16 w-16 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] disabled:opacity-50')}
        >
          <ActionIcon action={action} className="h-6 w-6 stroke-[2.4]" />
        </button>
      </div>
    )
  }
  return (
    <button
      type="button"
      aria-label={t('tabBar.account')}
      aria-haspopup="dialog"
      aria-expanded={account.open}
      aria-hidden={condensed || undefined}
      tabIndex={condensed ? -1 : undefined}
      data-condensed={condensed || undefined}
      onClick={account.onOpen}
      className={cn(CIRCLE, 'ef-dock-account h-16 w-16 flex-none')}
    >
      {/* Drawn initials (Monogram), so "Account" names the button alone (WCAG 2.5.3). */}
      <Monogram
        text={monogramOf(user.displayName || user.name)}
        className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--tint-soft))] text-sm font-bold text-[rgb(var(--tint-ink))]"
      />
    </button>
  )
}

/** The module switcher above the lead circle (board D6): Today and the modules the person may open. */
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
    <div
      ref={menu}
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="ef-glass ef-glass-edge absolute bottom-16 left-0 w-53 rounded-[22px] p-1.5 shadow-[var(--shadow-float)]"
    >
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
          <IconChip icon={place.icon} tone={SWITCHER_TONE[place.id as keyof typeof SWITCHER_TONE] ?? 'teal'} size={28} />
          {t(`phoneTabs.${place.labelKey}`)}
        </Link>
      ))}
    </div>
  )
}

/** Level 2's lead circle: back to Today; hold it (or press ↑) for the module switcher. */
function ModuleLead({ switcher }: { switcher: DockPlace[] }) {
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
    <div ref={box} className="pointer-events-auto relative flex-none">
      <button
        ref={button}
        type="button"
        aria-label={t('dock.lead')}
        aria-haspopup="menu"
        aria-expanded={open}
        onPointerDown={() => hold.start('lead')}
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
        className={cn(CIRCLE, PRESSABLE, 'text-[rgb(var(--text-primary))]')}
      >
        <ChevronLeft aria-hidden="true" className="h-6 w-6" strokeWidth={2.2} />
      </button>
      {open && switcher.length > 0 && <Switcher places={switcher} label={t('dock.switcher')} onClose={() => close(true)} />}
    </div>
  )
}

function ActionIcon({ action, className }: { action: PhoneChromeAction; className: string }) {
  const Icon = action.icon
  return Icon ? <Icon aria-hidden="true" className={className} /> : null
}

/** A pushed screen: back, the screen's primary action as the pill, and at most one secondary. */
function PushedDock({ parent }: { parent: string }) {
  const { t } = useTranslation('nav')
  const router = useRouter()
  const navigate = useNavigate()
  const chrome = usePhoneChrome()
  const primary = chrome?.chrome === 'pushed' ? chrome.primaryAction : undefined
  const secondary = chrome?.chrome === 'pushed' ? chrome.secondaryAction : undefined
  const instead = chrome?.chrome === 'pushed' ? chrome.back : undefined
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  // On the account sheet's trip the dock's back is the page's "‹ Account": the opener, with the sheet again (#760).
  const back = () => {
    if (returnToAccount(pathname)) return
    if (router.history.canGoBack()) router.history.back()
    else void navigate({ to: parent })
  }
  return (
    <>
      {instead ? (
        <button type="button" onClick={instead.onPress} className={cn(CIRCLE, 'w-auto px-4 text-phone-subhead font-semibold text-[rgb(var(--tint-ink))]')}>
          {instead.label}
        </button>
      ) : (
        <button type="button" aria-label={t('dock.back')} onClick={back} className={cn(CIRCLE, 'text-[rgb(var(--text-primary))]')}>
          <ChevronLeft aria-hidden="true" className="h-6 w-6" strokeWidth={2.2} />
        </button>
      )}
      {primary && (
        <button
          type="button"
          disabled={primary.enabled === false}
          onClick={primary.onPress}
          data-dock-primary=""
          className={cn(
            'pointer-events-auto flex h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-[28px] bg-[rgb(var(--tint))] px-5 text-phone-body font-semibold text-[rgb(var(--on-tint))] shadow-[var(--shadow-float)] disabled:opacity-50',
            FOCUS,
          )}
        >
          <ActionIcon action={primary} className="h-5.5 w-5.5 flex-none stroke-[2.4]" />
          <span className="truncate">{primary.label}</span>
        </button>
      )}
      {secondary &&
        (secondary.icon ? (
          <button
            type="button"
            aria-label={secondary.label}
            disabled={secondary.enabled === false}
            onClick={secondary.onPress}
            className={cn(CIRCLE, 'text-[rgb(var(--text-primary))] disabled:opacity-50')}
          >
            <ActionIcon action={secondary} className="h-5.5 w-5.5 stroke-[2.2]" />
          </button>
        ) : (
          <button
            type="button"
            disabled={secondary.enabled === false}
            onClick={secondary.onPress}
            className={cn(CIRCLE, 'w-auto px-4 text-phone-subhead font-semibold text-[rgb(var(--text-primary))] disabled:opacity-50')}
          >
            {secondary.label}
          </button>
        ))}
    </>
  )
}

/** Students and parents: their portal tabs, More, and the account circle, in the same glass. */
function PortalDock({ pathname, condensed, tapAllowed, account }: { pathname: string; condensed: boolean; tapAllowed: () => boolean; account: AccountControl }) {
  const { t } = useTranslation('nav')
  const { tabs, more, layout } = useTabLayout(MAX_TABS - 1)
  const [moreOpen, setMoreOpen] = useState(false)
  const active = matchActiveTab(pathname, layout)
  const views = tabs.map((tab) => ({ ...tab, badge: 0 }))
  return (
    <>
      <Capsule label={t('tabBar.label')} tabs={views} activeId={active} condensed={condensed} tapAllowed={tapAllowed}>
        {more.length > 0 && !condensed && (
          <button
            type="button"
            aria-label={t('tabBar.more')}
            aria-haspopup="dialog"
            aria-current={active === 'more' ? 'page' : undefined}
            onClick={() => setMoreOpen(true)}
            className={cn(
              'ef-dock-tab pointer-events-auto flex h-12.5 min-w-11.5 flex-none items-center justify-center rounded-[26px] px-2.75',
              active === 'more' ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-secondary))]',
              FOCUS,
            )}
          >
            <MoreHorizontal aria-hidden="true" className="h-6 w-6" strokeWidth={1.9} />
          </button>
        )}
      </Capsule>
      <AccountCircle condensed={condensed} account={account} />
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

export function PhoneDock() {
  const { t } = useTranslation('nav')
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
  const { condensed, tapAllowed } = useDockCondensed(keeps, pathname)
  // One account sheet on every level, hidden dock included: a module's set-up row and a setup
  // page's "‹ Account" open it through the account sheet channel where no circle shows (#760).
  const [accountOpen, setAccountOpen] = useState(false)
  const account = useMemo<AccountControl>(() => ({ open: accountOpen, onOpen: () => setAccountOpen(true) }), [accountOpen])
  const sheet = user ? (
    <PhoneAccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} label={t('userMenu.label', { name: user.displayName || user.name })} />
  ) : null

  if (model.level === 'hidden') return sheet

  const views = (places: DockPlace[]): TabView[] => places.map((p) => ({ id: p.id, href: p.href, icon: p.icon, label: t(`phoneTabs.${p.labelKey}`), badge: p.badge }))

  return (
    <div
      data-dock={model.level}
      className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex items-center gap-2.5 pb-[max(28px,var(--safe-bottom))] pl-[max(8px,var(--safe-left))] pr-[max(8px,var(--safe-right))]"
    >
      {model.level === 'root' && (
        <>
          <Capsule label={t('tabBar.label')} tabs={views(model.places)} activeId={model.activeId} condensed={condensed} tapAllowed={tapAllowed} />
          <AccountCircle condensed={condensed} account={account} />
        </>
      )}
      {model.level === 'module' && (
        <>
          <ModuleLead switcher={model.switcher} />
          <Capsule
            label={t('dock.sections', { module: t(`phoneTabs.${model.module}`) })}
            tabs={views(model.places)}
            activeId={model.activeId}
            condensed={condensed}
            tapAllowed={tapAllowed}
          />
        </>
      )}
      {model.level === 'pushed' && <PushedDock parent={model.parent} />}
      {model.level === 'portal' && <PortalDock pathname={pathname} condensed={condensed} tapAllowed={tapAllowed} account={account} />}
      {sheet}
    </div>
  )
}
