/**
 * The shell's one search (⌘K, FS-17): the CommandBar fed with what this person
 * may find, and the two small entry points the chrome mounts.
 *
 * Mount points, kept small so the chrome (FS-6 dock, FS-7 top bar) can move them:
 *   - `<GlobalSearch />` once in AppShell (the panel and the ⌘K / Ctrl+K / "/" keys);
 *   - `<SearchField />` in the desktop and iPad top bar;
 *   - `<SearchCircle />` at the dock's trailing end, before you (DK-13), never a dock tab;
 *   - `openSearch()` for anything else, such as Today's pull-down.
 *
 * Results follow the permission matrix: pages, settings and things to do pass
 * the sidebar's own ABAC rule; records are read only from lists the person may
 * open; a student or a parent searches only their portal's pages.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Search } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn, useMediaQuery } from '@edforge/ui'
import { useShellLayout } from '../../hooks/useShellLayout'
import { SIDEBAR_MODULES, type NavItem } from '../../config/sidebar-modules'
import { useSecureNavItems } from '../../hooks/useSecureNavItems'
import { useNavItemLabel } from '../../hooks/useShellNav'
import { useTextEntryFocused } from '../../hooks/useTextEntryFocused'
import {
  PORTAL_SEARCH_MODULES,
  SEARCH_ACTIONS,
  STAFF_SEARCH_MODULES,
  collectPages,
  isSearchShortcut,
  listHref,
  listSourceFor,
  rankHits,
  readRecent,
  rememberRecent,
  understand,
  usualJobs,
  type RecordSource,
  type SearchHit,
} from '../../lib/global-search'
import { phonePersona } from '../../lib/phone-persona'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { CommandBar, useSlowFlag, type CommandBarDevice, type CommandBarGroup, type CommandBarStatus } from './CommandBar'
import { GROUP_MAX, MIN_RECORD_QUERY, useSearchRecords } from './useSearchRecords'
import { useSearchNeeds } from './useSearchNeeds'
import { closeSearch, openSearch, releaseKeyboardPrimer, useSearchStore } from './search-store'

export { openSearch } from './search-store'

const NO_ITEMS: NavItem[] = []
const STAFF_PAGES = collectPages(STAFF_SEARCH_MODULES.map((id) => SIDEBAR_MODULES[id]))
const PORTAL_PAGES = collectPages(PORTAL_SEARCH_MODULES.map((id) => SIDEBAR_MODULES[id]))
const STAFF_ITEMS: NavItem[] = STAFF_PAGES.map(({ item }) => item)
const PORTAL_ITEMS: NavItem[] = PORTAL_PAGES.map(({ item }) => item)
const TOP_LEVEL = new Set(['home', 'home-student', 'home-parent'])
const MODULE_OF = new Map([...PORTAL_PAGES, ...STAFF_PAGES].map(({ item, module }) => [item.href!, module]))
const MODULE_OF_ACTION: Record<string, string> = { '/people': 'people', '/academics': 'academics', '/finance': 'finance', '/calendar': 'calendar' }

/** People and invoices are read 150ms after typing stops; pages and things to do answer on the first key. */
function useSettled(value: string, ms = 150): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return value === '' ? '' : settled
}

/** ⌘K and Ctrl+K open search on every page; "/" too when nothing is being typed and the page doesn't answer it itself (Calendar). */
function useGlobalSearchShortcut() {
  const typing = useTextEntryFocused()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isSearchShortcut(e, typing)) return
      e.preventDefault()
      if (!useSearchStore.getState().open) openSearch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [typing])
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}

/** Phone: the sheet. A tablet, or any touch screen past phone size (an iPad on its side): the iPad panel. */
function useDevice(): CommandBarDevice {
  const layout = useShellLayout()
  const coarse = useMediaQuery('(pointer: coarse)')
  if (layout === 'phone-portrait' || layout === 'phone-landscape') return 'phone'
  return layout === 'tablet' || coarse ? 'ipad' : 'desktop'
}

export function GlobalSearch() {
  const { t, i18n } = useTranslation('nav')
  const open = useSearchStore((s) => s.open)
  const published = useSearchStore((s) => s.published)
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const device = useDevice()
  const label = useNavItemLabel()
  const online = useOnline()
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = user ? phonePersona(user, schoolId) : null
  const staff = persona !== null
  const pages = useSecureNavItems(staff ? STAFF_ITEMS : PORTAL_ITEMS)
  const actions = useSecureNavItems(staff ? (SEARCH_ACTIONS as NavItem[]) : NO_ITEMS)
  useGlobalSearchShortcut()

  const [query, setQuery] = useState('')
  const [everywhere, setEverywhere] = useState(false)
  const [recent, setRecent] = useState<SearchHit[]>([])
  const [centerX, setCenterX] = useState<number | undefined>()
  useEffect(() => {
    if (open) {
      setRecent(readRecent(schoolId))
      const main = document.getElementById('main-content')?.getBoundingClientRect()
      setCenterX(main && main.width > 0 ? main.left + main.width / 2 : undefined)
      window.requestAnimationFrame(releaseKeyboardPrimer)
    } else {
      setQuery('')
      setEverywhere(false)
    }
  }, [open, schoolId])

  // The place search starts from: what the page published, else the list this route shows.
  const listSource: RecordSource | null = published?.kind === 'list' ? published.source : listSourceFor(pathname)
  const scopeSource = !everywhere && staff && published?.kind !== 'record' ? listSource : null
  const recordScope = !everywhere && published?.kind === 'record' ? published : null
  const scopeLabel = recordScope ? recordScope.label : scopeSource ? t(`search.scope.${scopeSource}`) : null

  const settled = useSettled(query)
  const understood = useMemo(() => understand(settled), [settled])
  const records = useSearchRecords(understood, open && online)

  const pageHits = useMemo<SearchHit[]>(
    () =>
      pages.map((p) => {
        const owner = MODULE_OF.get(p.href!)
        const module = owner && !TOP_LEVEL.has(owner) ? t(`search.module.${owner}`) : undefined
        const setting = p.href!.startsWith('/settings')
        return { key: `page:${p.href}`, kind: setting ? 'setting' : 'page', title: label(p), detail: module === label(p) ? undefined : module, href: p.href!, icon: p.icon }
      }),
    [pages, label, t],
  )
  const actionHits = useMemo<SearchHit[]>(
    () =>
      actions.map((a) => {
        const area = Object.entries(MODULE_OF_ACTION).find(([prefix]) => a.href!.startsWith(prefix))?.[1]
        return { key: `action:${a.id}`, kind: 'action', title: label(a), detail: area ? t(`search.module.${area}`) : undefined, href: a.href!, icon: a.icon }
      }),
    [actions, label, t],
  )

  const jobs = useMemo<SearchHit[]>(() => {
    if (recordScope?.jobs?.length) return []
    const allowed = actionHits.map((h) => ({ ...h, id: h.key.slice('action:'.length) }))
    return usualJobs(persona, allowed)
  }, [actionHits, persona, recordScope])
  const scopedJobs = useMemo<SearchHit[]>(
    () => (recordScope?.jobs ?? []).map((j) => ({ key: `job:${j.id}`, kind: 'action', title: j.label, detail: j.detail, href: j.href, icon: j.icon })),
    [recordScope],
  )
  const needsAll = useSearchNeeds(persona, open && !recordScope)
  const needs = recordScope ? scopedJobs : needsAll

  const q = query.trim()
  const fresh = settled === query
  const groups = useMemo<CommandBarGroup[]>(() => {
    if (!q) return []
    const out: CommandBarGroup[] = []
    const term = understood.kind === 'plain' ? q : understood.term
    for (const g of fresh ? records.groups : []) {
      const what = t(`search.source.${g.source}`)
      const href = listHref(g.source, term)
      const heading =
        understood.kind === 'pay' && g.source === 'student'
          ? t('search.group.pay')
          : understood.kind === 'invoice' && g.source === 'invoice'
            ? t('search.group.invoiceNumber', { number: understood.term })
            : t(`search.group.${g.source}`)
      out.push({
        id: g.source,
        label: heading,
        hits: g.hits,
        more: g.more && href ? { label: g.total ? t('search.showAllCount', { n: new Intl.NumberFormat(i18n.language === 'ne' ? 'ne-NP' : 'en-US').format(g.total), what }) : t('search.showAll', { what }), href } : undefined,
      })
    }
    // A list scope reads its own list first.
    if (scopeSource) out.sort((a, b) => Number(b.id === scopeSource) - Number(a.id === scopeSource))
    if (understood.kind === 'plain') {
      const recentHits = rankHits(q, recent, GROUP_MAX).filter((h) => !out.some((g) => g.hits.some((x) => x.key === h.key)))
      const push = (id: string, hits: SearchHit[]) => hits.length && out.push({ id, label: t(`search.group.${id}`), hits })
      push('action', rankHits(q, actionHits, GROUP_MAX))
      push('recent', recentHits)
      push('page', rankHits(q, pageHits.filter((h) => h.kind === 'page'), GROUP_MAX))
      push('setting', rankHits(q, pageHits.filter((h) => h.kind === 'setting'), GROUP_MAX))
    }
    return out
  }, [q, fresh, records.groups, understood, scopeSource, recent, actionHits, pageHits, t, i18n.language])

  const busy = q.length >= MIN_RECORD_QUERY && online && records.sources.length > 0 && (!fresh || records.loading)
  const slow = useSlowFlag(busy)
  const sourcesText = useMemo(() => {
    const names = records.sources.map((s) => t(`search.source.${s}`))
    try {
      return new Intl.ListFormat(i18n.language === 'ne' ? 'ne' : 'en', { type: 'conjunction' }).format(names)
    } catch {
      return names.join(', ')
    }
  }, [records.sources, t, i18n.language])

  const status: CommandBarStatus = !q
    ? null
    : !online && q.length >= MIN_RECORD_QUERY
      ? { kind: 'offline' }
      : records.failed && !busy
        ? { kind: 'failed' }
        : busy
          ? slow
            ? { kind: 'searching', text: t('search.searching', { sources: sourcesText }) }
            : null
          : groups.length === 0
            ? { kind: 'none', query: q }
            : null

  const go = (href: string, hit?: SearchHit) => {
    if (hit) rememberRecent(schoolId, hit)
    closeSearch()
    void navigate({ to: href as never })
  }

  const examples = useMemo(() => searchExamples(t, scopeSource, actions.length > 0, pages.some((p) => p.href?.startsWith('/finance'))), [t, scopeSource, actions.length, pages])

  return (
    <CommandBar
      open={open}
      onClose={closeSearch}
      device={device}
      query={query}
      onQuery={setQuery}
      scope={scopeLabel ? { label: scopeLabel, onClear: () => setEverywhere(true) } : null}
      examples={examples}
      jobs={jobs}
      needs={needs}
      recent={recent}
      groups={groups}
      status={status}
      onRetry={records.retry}
      onChoose={(hit) => go(hit.href, hit)}
      onGo={(href, hit) => go(href, hit && hit.kind !== 'action' && hit.kind !== 'page' ? hit : undefined)}
      centerX={device === 'desktop' ? centerX : undefined}
    />
  )
}

type T = (key: string, opts?: Record<string, unknown>) => string

/** What the field suggests trying, fitted to the page: its own list first ("an invoice number" on Invoices). */
function searchExamples(t: T, source: RecordSource | null, staff: boolean, finance: boolean): string[] {
  const all = staff ? ['name', 'number', 'teacher', ...(finance ? ['invoice'] : []), 'job', 'setting'] : ['setting']
  const first = source === 'invoice' ? 'invoice' : source === 'staff' ? 'teacher' : source === 'student' ? 'number' : null
  const order = first ? [first, ...all.filter((k) => k !== first)] : all
  return order.map((k) => t(`search.examples.${k}`))
}

/** "⌘K" on a Mac, "Ctrl K" elsewhere. */
function searchShortcutLabel(): string {
  const platform = typeof navigator === 'undefined' ? '' : navigator.platform
  return /Mac|iPhone|iPad/.test(platform) ? '⌘K' : 'Ctrl K'
}

/**
 * The top bar's search field (desktop and iPad): a 280px rounded field reading "Search for" and one example that rises
 * in every few seconds, pausing on hover and focus; Reduce Motion shows one still line. Its name never changes.
 */
export function SearchField({ className }: { className?: string }) {
  const { t } = useTranslation('nav')
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const staff = !!user && phonePersona(user, schoolId) !== null
  const reduce = useReducedMotion()
  const examples = useMemo(() => searchExamples(t as T, listSourceFor(pathname), staff, staff), [t, pathname, staff])
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => setI(0), [pathname])
  useEffect(() => {
    if (reduce || paused || examples.length < 2) return
    const id = window.setInterval(() => setI((n) => (n + 1) % examples.length), 2920)
    return () => window.clearInterval(id)
  }, [reduce, paused, examples.length])
  const text = t('search.lead', { example: examples[reduce ? 0 : i % examples.length] })
  return (
    <button
      type="button"
      onClick={(e) => openSearch(e.currentTarget)}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      aria-label={t('search.label')}
      aria-keyshortcuts="Meta+K Control+K /"
      aria-haspopup="dialog"
      data-search-field=""
      className={cn(
        'flex h-9 w-70 flex-none items-center gap-2 rounded-full bg-[rgb(var(--background-tertiary))] pl-3 pr-2 text-left text-sm text-[rgb(var(--text-secondary))] transition-colors hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_80%,rgb(var(--text-primary))_6%)] pointer-coarse:h-11',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]',
        className,
      )}
    >
      <Search aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={2} />
      <span aria-hidden="true" className="relative min-w-0 flex-1 overflow-hidden whitespace-nowrap">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={text}
            className="block truncate"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.16, 1, 0.3, 1] } }}
            exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.15 } }}
          >
            {text}
          </motion.span>
        </AnimatePresence>
      </span>
      <kbd aria-hidden="true" className="flex-none rounded-md border border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] px-1.5 py-0.5 font-sans text-2xs font-semibold text-[rgb(var(--text-tertiary))]">
        {searchShortcutLabel()}
      </kbd>
    </button>
  )
}

/**
 * The dock's search circle (DK-13): a round glass button at the dock's trailing end, before you. A circle, never a dock
 * tab. The dock passes its own circle style; this only adds the glyph, the name and what a press does.
 */
export function SearchCircle({ className }: { className?: string }) {
  const { t } = useTranslation('nav')
  return (
    <button
      type="button"
      onClick={(e) => openSearch(e.currentTarget)}
      aria-label={t('search.button')}
      aria-keyshortcuts="Meta+K Control+K"
      aria-haspopup="dialog"
      data-dock-search=""
      className={cn('text-[rgb(var(--text-primary))]', className)}
    >
      <Search aria-hidden="true" className="h-6 w-6" strokeWidth={1.9} />
    </button>
  )
}
