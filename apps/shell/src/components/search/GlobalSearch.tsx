/**
 * The shell's one search (⌘K, FS-17): the CommandBar fed with what this person
 * may find. `<GlobalSearch />` sits once in AppShell and registers with the
 * search channel (`@edforge/config/search-channel`), so the chrome draws its
 * entry points (the desktop bar's field, the dock's circle, DK-13) and opens it
 * with the channel's `openSearch()`; Today's pull-down calls the same function.
 * ⌘K / Ctrl+K, and "/" when nothing is being typed, open it on every page.
 *
 * Results follow the permission matrix: pages, settings and things to do pass
 * the sidebar's own ABAC rule; records are read only from lists the person may
 * open, and only by staff; a student or a parent searches only their portal's
 * pages and settings, and never reads another person's record.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useMediaQuery } from '@edforge/ui'
import { registerSearch } from '@edforge/config/search-channel'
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
import { worksAt } from '../../lib/shell-people'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { CommandBar, useSlowFlag, type CommandBarDevice, type CommandBarGroup, type CommandBarStatus } from './CommandBar'
import { GROUP_MAX, MIN_RECORD_QUERY, useSearchRecords } from './useSearchRecords'
import { useSearchNeeds } from './useSearchNeeds'
import { closeSearch, releaseKeyboardPrimer, showSearch, trackPresses, useSearchStore } from './search-store'

export { openSearch } from '@edforge/config/search-channel'

/** Registers search with the channel, which shows the chrome's search controls; unregisters on unmount. */
function useSearchChannel() {
  useEffect(() => {
    const untrack = trackPresses()
    const unregister = registerSearch(() => {
      if (!useSearchStore.getState().open) showSearch()
    })
    return () => {
      unregister()
      untrack()
    }
  }, [])
}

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
      if (!useSearchStore.getState().open) showSearch()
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
  const staff = persona !== null && worksAt(user, schoolId)
  const pages = useSecureNavItems(staff ? STAFF_ITEMS : PORTAL_ITEMS)
  const actions = useSecureNavItems(staff ? (SEARCH_ACTIONS as NavItem[]) : NO_ITEMS)
  useSearchChannel()
  useGlobalSearchShortcut()

  const [query, setQuery] = useState('')
  const [everywhere, setEverywhere] = useState(false)
  const [recent, setRecent] = useState<SearchHit[]>([])
  const [centerX, setCenterX] = useState<number | undefined>()
  useEffect(() => {
    if (open) {
      setRecent(staff ? readRecent(schoolId) : [])
      const main = document.getElementById('main-content')?.getBoundingClientRect()
      setCenterX(main && main.width > 0 ? main.left + main.width / 2 : undefined)
      window.requestAnimationFrame(releaseKeyboardPrimer)
    } else {
      setQuery('')
      setEverywhere(false)
    }
  }, [open, schoolId, staff])

  // The place search starts from: what the page published, else the list this route shows.
  const listSource: RecordSource | null = published?.kind === 'list' ? published.source : listSourceFor(pathname)
  const scopeSource = !everywhere && staff && published?.kind !== 'record' ? listSource : null
  const recordScope = !everywhere && published?.kind === 'record' ? published : null
  const scopeLabel = recordScope ? recordScope.label : scopeSource ? t(`search.scope.${scopeSource}`) : null

  const settled = useSettled(query)
  const understood = useMemo(() => understand(settled), [settled])
  const records = useSearchRecords(understood, open && online && staff)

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
  const needsAll = useSearchNeeds(staff ? persona : null, open && staff && !recordScope)
  const needs = recordScope ? scopedJobs : needsAll

  const q = query.trim()
  const fresh = settled === query
  const groups = useMemo<CommandBarGroup[]>(() => {
    if (!q) return []
    const out: CommandBarGroup[] = []
    const term = understood.kind === 'plain' ? q : understood.term
    for (const g of fresh && staff ? records.groups : []) {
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
  }, [q, fresh, staff, records.groups, understood, scopeSource, recent, actionHits, pageHits, t, i18n.language])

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
    : !online && staff && q.length >= MIN_RECORD_QUERY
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
      noneHelp={staff ? t('search.noneHelp') : t('search.noneHelpPortal')}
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
