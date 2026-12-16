/**
 * Global search (⌘K): one field that finds students, staff, invoices, pages,
 * settings and actions from anywhere (Shell deep review, P1 #1).
 *
 * Like the invoice form it is quiet until asked: empty, it offers the places
 * and actions the person uses (and what they opened last); typed, it shows
 * the best few of each kind, pages first because they answer at once, then
 * the records the API finds. A centred panel on tablet and desktop, a full
 * screen with Cancel on a phone, as iOS search does.
 *
 * Opened by ⌘K / Ctrl+K (or "/" when not typing), the header's search button
 * and the phone's Today search field. Headless UI's Combobox carries the
 * ARIA: arrows move, Enter opens, Escape closes.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { useNavigate } from '@tanstack/react-router'
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Clock, Loader2, Search } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, useIsPhone } from '@edforge/ui'
import { SIDEBAR_MODULES, type NavItem } from '../../config/sidebar-modules'
import { useSecureNavItems } from '../../hooks/useSecureNavItems'
import { useNavItemLabel } from '../../hooks/useShellNav'
import { useTextEntryFocused } from '../../hooks/useTextEntryFocused'
import { PORTAL_SEARCH_MODULES, SEARCH_ACTIONS, STAFF_SEARCH_MODULES, collectPages, isSearchShortcut, rankHits, readRecent, rememberRecent, type SearchHit } from '../../lib/global-search'
import { cn } from '../../lib/utils'
import { phonePersona } from '../../lib/phone-persona'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { useShell } from '../../lib/shell-context'
import { MIN_RECORD_QUERY, useSearchRecords } from './useSearchRecords'

const NO_ITEMS: NavItem[] = []

interface SearchStore {
  open: boolean
  setOpen: (open: boolean) => void
}

/** Open and close search from anywhere in the shell (the header button, the phone's Today field). */
// Motion tokens (design language M-2, M-4): base 220 ms ease-out in, 120 ms ease-in out.
const EASE_OUT = [0.16, 1, 0.3, 1] as const
const EASE_IN = [0.4, 0, 1, 1] as const

export const useGlobalSearch = create<SearchStore>((set) => ({ open: false, setOpen: (open) => set({ open }) }))

const STAFF_PAGES = collectPages(STAFF_SEARCH_MODULES.map((id) => SIDEBAR_MODULES[id]))
const PORTAL_PAGES = collectPages(PORTAL_SEARCH_MODULES.map((id) => SIDEBAR_MODULES[id]))
const STAFF_ITEMS: NavItem[] = STAFF_PAGES.map(({ item }) => item)
const PORTAL_ITEMS: NavItem[] = PORTAL_PAGES.map(({ item }) => item)
const TOP_LEVEL = new Set(['home', 'home-student', 'home-parent'])
/** Each page's module, said under its name ("Students · Academics"), unless it is a top-level place. */
const MODULE_TITLE = new Map([...PORTAL_PAGES, ...STAFF_PAGES].map(({ item, module }) => [item.href!, module]))

/** The query, 180 ms after the last key, so the API reads a word, not each letter. */
function useSettled(value: string, ms = 180): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return value === '' ? '' : settled
}

/** ⌘K, Ctrl+K and "/" open search on every page. */
export function useGlobalSearchShortcut() {
  const setOpen = useGlobalSearch((s) => s.setOpen)
  const typing = useTextEntryFocused()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A page that already answers the key (Calendar's own "/" search) keeps it; ⌘K still opens this.
      if (e.defaultPrevented || !isSearchShortcut(e, typing)) return
      e.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen, typing])
}

/** "⌘K" on a Mac, "Ctrl K" elsewhere. */
export function searchShortcutLabel(): string {
  const platform = typeof navigator === 'undefined' ? '' : navigator.platform
  return /Mac|iPhone|iPad/.test(platform) ? '⌘K' : 'Ctrl K'
}

interface Group {
  id: string
  label: string
  hits: SearchHit[]
}

export function GlobalSearch() {
  const { t } = useTranslation('nav')
  const open = useGlobalSearch((s) => s.open)
  const setOpen = useGlobalSearch((s) => s.setOpen)
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  const label = useNavItemLabel()
  const [query, setQuery] = useState('')
  const settled = useSettled(query)
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const { activeSchool } = useShell()
  // Staff search the school's modules; a student or a parent (no staff persona) searches the portal.
  const staff = !!user && phonePersona(user, schoolId) !== null
  const pages = useSecureNavItems(staff ? STAFF_ITEMS : PORTAL_ITEMS)
  const actions = useSecureNavItems(staff ? (SEARCH_ACTIONS as NavItem[]) : NO_ITEMS)
  const records = useSearchRecords(settled)
  // Headless UI leaves focus on the dialog on touch screens; search opens ready to type everywhere (verifier, 16 Dec).
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) return
    const id = window.requestAnimationFrame(() => {
      if (document.activeElement !== inputRef.current) inputRef.current?.focus({ preventScroll: true })
      releaseKeyboardPrimer()
    })
    return () => window.cancelAnimationFrame(id)
  }, [open])
  // Until a word is typed the field teaches what it finds: one example at a time ("a student's name", "take a
  // payment"…). Under Reduce Motion the plain placeholder stays.
  const reduceMotion = useReducedMotion()
  const examples = Object.values((t('search.examples', { returnObjects: true }) as unknown as Record<string, string>) ?? {})
  const cycling = !query && !reduceMotion && examples.length > 0
  const [recent, setRecent] = useState<SearchHit[]>([])
  useGlobalSearchShortcut()

  useEffect(() => {
    if (open) setRecent(readRecent(schoolId))
    else setQuery('')
  }, [open])

  const pageHits = useMemo<SearchHit[]>(
    () =>
      pages.map((p) => {
        // A page inside a module says which ("Students · Academics"); a top-level place says nothing.
        const owner = MODULE_TITLE.get(p.href!)
        const module = owner && !TOP_LEVEL.has(owner) ? t(`search.module.${owner}`) : undefined
        return { key: `page:${p.href}`, kind: 'page', title: label(p), detail: module === label(p) ? undefined : module, href: p.href!, icon: p.icon }
      }),
    [pages, label, t],
  )
  const actionHits = useMemo<SearchHit[]>(() => actions.map((a) => ({ key: `action:${a.id}`, kind: 'action', title: label(a), href: a.href!, icon: a.icon })), [actions, label])

  const q = query.trim()
  const groups: Group[] = useMemo(() => {
    if (!q) {
      return [
        { id: 'recent', label: t('search.group.recent'), hits: recent.map((h) => ({ ...h, kind: 'recent' as const, icon: Clock })) },
        { id: 'actions', label: t('search.group.actions'), hits: actionHits.slice(0, 4) },
        { id: 'pages', label: t('search.group.pages'), hits: pageHits.slice(0, 6) },
      ].filter((g) => g.hits.length > 0)
    }
    const fresh = settled === query
    return [
      { id: 'pages', label: t('search.group.pages'), hits: rankHits(q, pageHits, 5) },
      { id: 'actions', label: t('search.group.actions'), hits: rankHits(q, actionHits, 3) },
      { id: 'students', label: t('search.group.students'), hits: fresh ? records.students : [] },
      { id: 'staff', label: t('search.group.staff'), hits: fresh ? records.staff : [] },
      { id: 'invoices', label: t('search.group.invoices'), hits: fresh ? records.invoices : [] },
    ].filter((g) => g.hits.length > 0)
  }, [q, query, settled, recent, actionHits, pageHits, records, t])

  const count = groups.reduce((n, g) => n + g.hits.length, 0)
  const waiting = q.length >= MIN_RECORD_QUERY && (settled !== query || records.loading)

  const choose = (hit: SearchHit | null) => {
    if (!hit) return
    rememberRecent(schoolId, hit)
    setOpen(false)
    void navigate({ to: hit.href as never })
  }

  let row = 0
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open && (
          <Dialog static open initialFocus={inputRef} onClose={() => setOpen(false)} className="relative z-[70]">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.22, ease: EASE_OUT } }}
              exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_IN } }}
              className="fixed inset-0 bg-[rgb(var(--background-overlay)/0.35)] backdrop-blur-[2px]"
            />
            <div className={cn('fixed inset-0 flex justify-center', isPhone ? 'items-stretch' : 'items-start px-4 pt-[12vh]')}>
              <DialogPanel
                as={motion.div}
                initial={{ opacity: 0, scale: isPhone ? 1 : 0.98, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
                exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_IN } }}
                className={cn(
                  'flex w-full flex-col overflow-hidden bg-[rgb(var(--background-elevated))]',
                  isPhone ? 'h-full pt-[var(--safe-top)]' : 'max-h-[70vh] max-w-160 rounded-2xl shadow-[var(--shadow-float)] ring-[0.5px] ring-[rgb(var(--border-primary)/0.15)]',
                )}
              >
                <DialogTitle className="sr-only">{t('search.title')}</DialogTitle>
                <Combobox<SearchHit | null> value={null} onChange={choose} immediate>
                  <div className={cn('flex flex-none items-center gap-2 border-b-[0.5px] border-[rgb(var(--border-primary)/0.15)]', isPhone ? 'px-3 py-2' : 'px-4')}>
                    <div className={cn('relative flex min-w-0 flex-1 items-center gap-2.5', isPhone && 'h-11 rounded-xl bg-[rgb(var(--background-tertiary))] px-3')}>
                      {waiting ? (
                        <Loader2 aria-hidden="true" className="h-5 w-5 flex-none animate-spin text-[rgb(var(--text-tertiary))]" />
                      ) : (
                        <Search aria-hidden="true" className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" />
                      )}
                      <ComboboxInput
                        ref={inputRef}
                        autoFocus
                        aria-label={t('search.title')}
                        placeholder={cycling ? '' : t('search.placeholder')}
                        autoComplete="off"
                        spellCheck={false}
                        enterKeyHint="go"
                        maxLength={100}
                        onChange={(e) => setQuery(e.target.value)}
                        className={cn(
                          'min-w-0 flex-1 border-0 bg-transparent p-0 text-[rgb(var(--text-primary))] outline-none placeholder:text-[rgb(var(--text-tertiary))] focus:ring-0',
                          isPhone ? 'h-11 text-base' : 'h-14 text-lg',
                        )}
                      />
                      {cycling && <ExampleHint examples={examples} lead={t('search.exampleLead')} isPhone={isPhone} />}
                    </div>
                    {isPhone ? (
                      <button type="button" onClick={() => setOpen(false)} className="h-11 flex-none px-1 text-base font-medium text-[rgb(var(--tint))]">
                        {t('search.cancel')}
                      </button>
                    ) : (
                      <kbd className="flex-none rounded-md border-[0.5px] border-[rgb(var(--border-primary)/0.3)] px-1.5 py-0.5 font-sans text-xs text-[rgb(var(--text-tertiary))]">esc</kbd>
                    )}
                  </div>

                  <ComboboxOptions static className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2 empty:hidden">
                    {groups.map((g) => (
                      <Fragment key={g.id}>
                        <p role="presentation" className="px-2.5 pb-1 pt-2.5 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))] first:pt-1">
                          {g.label}
                        </p>
                        {g.hits.map((hit) => {
                          const Icon = hit.icon
                          const order = Math.min(row++, 8)
                          return (
                            <ComboboxOption
                              key={hit.key}
                              value={hit}
                              as={motion.div}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0, transition: { duration: 0.15, ease: EASE_OUT, delay: order * 0.02 } }}
                              className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--tint-soft))] data-[focus]:text-[rgb(var(--tint-ink))]"
                            >
                              {hit.person ? (
                                <Avatar name={hit.title} src={hit.person.picture} size="sm" decorative className="flex-none" />
                              ) : (
                                <span className="flex h-8 w-8 flex-none items-center justify-center">
                                  {Icon && <Icon aria-hidden="true" className="h-5 w-5 text-[rgb(var(--text-secondary))] group-data-[focus]:text-[rgb(var(--tint-ink))]" strokeWidth={1.9} />}
                                </span>
                              )}
                              <span className="flex min-w-0 flex-1 flex-col">
                                <span className="truncate text-sm font-semibold leading-5">{hit.title}</span>
                                {hit.detail && <span className="truncate text-phone-footnote text-[rgb(var(--text-secondary))]">{hit.detail}</span>}
                              </span>
                              <ArrowRight aria-hidden="true" className="h-4 w-4 flex-none opacity-0 group-data-[focus]:opacity-100" />
                            </ComboboxOption>
                          )
                        })}
                      </Fragment>
                    ))}
                  </ComboboxOptions>

                  {q && count === 0 && !waiting && (
                    <p role="status" className="px-6 py-10 text-center text-sm text-[rgb(var(--text-secondary))]">
                      {activeSchool?.name ? t('search.noneAt', { query: q, school: activeSchool.name }) : t('search.none', { query: q })}
                    </p>
                  )}
                  {!isPhone && (
                    <p className="flex flex-none gap-4 border-t-[0.5px] border-[rgb(var(--border-primary)/0.15)] px-4 py-2 text-xs text-[rgb(var(--text-tertiary))]">
                      <span>{t('search.hintMove')}</span>
                      <span>{t('search.hintOpen')}</span>
                      <span className="ml-auto">{q.length > 0 && q.length < MIN_RECORD_QUERY ? t('search.hintMore') : activeSchool?.name ? t('search.hintScopeAt', { school: activeSchool.name }) : t('search.hintScope')}</span>
                    </p>
                  )}
                </Combobox>
              </DialogPanel>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </MotionConfig>
  )
}

/** The header's search button (tablet and desktop): looks like a field, opens the panel. */
/** The field's cycling hint: a fixed lead ("Search") and one example that settles in every few seconds. */
function ExampleHint({ examples, lead, isPhone }: { examples: string[]; lead: string; isPhone: boolean }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setI((n) => (n + 1) % examples.length), 2600)
    return () => window.clearInterval(id)
  }, [examples.length])
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-y-0 flex items-center gap-1 overflow-hidden whitespace-nowrap text-[rgb(var(--text-tertiary))]',
        isPhone ? 'left-10.5 text-base' : 'left-7.5 text-lg',
      )}
    >
      <span>{lead}</span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={i}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
          exit={{ opacity: 0, y: -8, transition: { duration: 0.12, ease: EASE_IN } }}
          className="truncate"
        >
          {examples[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/**
 * iOS shows the keyboard only for a focus made inside the tap itself, and the search field doesn't exist yet at
 * that moment. So a touch opener focuses an invisible field first; moving focus to the real one keeps the keyboard.
 */
let primer: HTMLInputElement | null = null
function primeKeyboard(): void {
  if (typeof window === 'undefined' || !window.matchMedia?.('(pointer: coarse)').matches) return
  releaseKeyboardPrimer()
  primer = document.createElement('input')
  primer.setAttribute('aria-hidden', 'true')
  primer.tabIndex = -1
  primer.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none'
  document.body.appendChild(primer)
  primer.focus({ preventScroll: true })
}
function releaseKeyboardPrimer(): void {
  primer?.remove()
  primer = null
}

function openSearch(setOpen: (open: boolean) => void) {
  primeKeyboard()
  setOpen(true)
}

export function SearchButton({ className }: { className?: string }) {
  const { t } = useTranslation('nav')
  const setOpen = useGlobalSearch((s) => s.setOpen)
  return (
    <button
      type="button"
      onClick={() => openSearch(setOpen)}
      aria-keyshortcuts="Meta+K Control+K"
      data-search-button=""
      className={cn(
        'flex h-9 min-w-0 items-center gap-2 rounded-lg bg-[var(--shell-ni-hover)] px-3 text-sm text-[var(--shell-text-2)] transition-colors hover:text-[var(--shell-text-1)] pointer-coarse:h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]',
        className,
      )}
    >
      <Search aria-hidden="true" className="h-4 w-4 flex-none" strokeWidth={2} />
      <span className="min-w-0 flex-1 truncate text-left">{t('search.button')}</span>
      <kbd aria-hidden="true" className="flex-none font-sans text-xs">
        {searchShortcutLabel()}
      </kbd>
    </button>
  )
}

/** The phone's search field under Today's large title (iOS: search sits under the title). */
export function PhoneSearchField() {
  const { t } = useTranslation('nav')
  const setOpen = useGlobalSearch((s) => s.setOpen)
  return (
    <button
      type="button"
      onClick={() => openSearch(setOpen)}
      data-search-button=""
      className="flex h-11 w-full items-center gap-2 rounded-xl bg-[rgb(var(--background-tertiary))] px-3 text-left text-base text-[rgb(var(--text-secondary))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]"
    >
      <Search aria-hidden="true" className="h-5 w-5 flex-none" />
      <span className="truncate">{t('search.button')}</span>
    </button>
  )
}
