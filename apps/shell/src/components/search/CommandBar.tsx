/**
 * The CommandBar (design-language/components/CommandBar, R-21, R-29): one
 * search for the whole app, drawn once here and composed by the shell
 * (`GlobalSearch`) and the dev fixture. It is only a view: what to show comes
 * in as props, and every choice goes out as a callback.
 *
 * - Desktop: a 620px column 56px from the top, centred over the page, on a 24%
 *   scrim. iPad: the same panel, full width less 16px a side. Phone: a
 *   full-height sheet with a plain Cancel; the dock is under it.
 * - No preview pane and no keyboard legend: the row you pick opens up in place
 *   with one sentence and its next step as the one filled button, Open beside it.
 * - A dialog holding a combobox and a listbox with aria-activedescendant; the
 *   field's name stays fixed while its hint rotates (aria-hidden); a polite
 *   live region says how many results there are; ↑ ↓ move, Enter opens,
 *   Escape closes. The picked row's next step and Open are options of their
 *   own, right after the row (no control inside an option), so ↓ reaches them.
 * - Motion (M-9, M-10, R-15): opens from 0.98 and fades over 220ms, closes in
 *   150ms; results cross-fade from 60% in 150ms and never fly in; the picked
 *   row opens over 220ms. Reduce Motion: everything at once.
 * - Headless UI's Dialog directly, not the kit's Modal or Sheet: Modal always
 *   draws a titled header and a padded body over a blurred 50% scrim, centred
 *   in the viewport; Sheet is a bottom sheet with a handle and a top gap. This
 *   design has neither header nor handle, a 24% scrim, a column anchored 56px
 *   from the top over the page, and focus that starts in the field.
 */
import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronRight, FileText, Loader2, Search, X } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, cn } from '@edforge/ui'
import type { SearchHit } from '../../lib/global-search'

export type CommandBarDevice = 'phone' | 'ipad' | 'desktop'

export interface CommandBarGroup {
  id: string
  /** The heading says what was understood ("Take a payment from…", "Invoice 0412") or the everyday group name. */
  label: string
  hits: SearchHit[]
  /** "Show all 5 students": the list's own page, filtered by what was typed. */
  more?: { label: string; href: string }
}

export type CommandBarStatus =
  | { kind: 'searching'; text: string }
  | { kind: 'failed' }
  | { kind: 'offline' }
  | { kind: 'none'; query: string }
  | null

export interface CommandBarProps {
  open: boolean
  onClose: () => void
  device: CommandBarDevice
  query: string
  onQuery: (query: string) => void
  /** The place search starts from ("In invoices", "For Aarav Sharma"); its × or Backspace in the empty field searches everything. */
  scope?: { label: string; onClear: () => void } | null
  /** What to try, rotating in the empty field ("a name", "a student number"). The first is the still line under Reduce Motion. */
  examples: string[]
  /** Before typing: the usual jobs as round buttons, Needs you in sentences, Recently opened as small name buttons. Never an empty box. */
  jobs?: SearchHit[]
  needs?: SearchHit[]
  recent?: SearchHit[]
  /** While typing: the groups, at most three rows each. */
  groups: CommandBarGroup[]
  status: CommandBarStatus
  /** The line under "Nothing called …": what else to try, fitted to what this person can search. */
  noneHelp?: string
  onRetry?: () => void
  /** A row opened (Enter, a tap, Open). */
  onChoose: (hit: SearchHit) => void
  /** A next step, a job, "Show all" or a Needs you sentence. */
  onGo: (href: string, hit?: SearchHit) => void
  /** Desktop: the page's centre, so the column sits over the page and not the sidebar. */
  centerX?: number
  /** Dev fixture: draw a row already picked. */
  initialActive?: number
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const
const EASE_SHEET = [0.32, 0.72, 0, 1] as const
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]'

/** The typed letters in bold, where the title holds them. */
function Marked({ text, query }: { text: string; query: string }) {
  const q = query.trim()
  const i = q ? text.toLocaleLowerCase().indexOf(q.toLocaleLowerCase()) : -1
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <b className="font-bold">{text.slice(i, i + q.length)}</b>
      {text.slice(i + q.length)}
    </>
  )
}

function Lead({ hit, touch, on }: { hit: SearchHit; touch: boolean; on?: boolean }) {
  if (hit.person) {
    return <Avatar name={hit.title} src={hit.person.picture} decorative data-clarity-mask="true" className={cn('flex-none text-2xs ring-0', touch ? 'h-9 w-9' : 'h-7 w-7')} />
  }
  const Icon = hit.icon ?? FileText
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid flex-none place-items-center rounded-lg text-[rgb(var(--text-secondary))]',
        touch ? 'h-9 w-9' : 'h-7 w-7',
        on ? 'bg-[rgb(var(--background-secondary))]' : 'bg-[rgb(var(--background-tertiary))]',
      )}
    >
      <Icon className="h-4 w-4" strokeWidth={2} />
    </span>
  )
}

/** The rotating "Try a name" in the empty field: each rises in over 320ms and holds 2.6s. */
function Hint({ examples, still, className }: { examples: string[]; still: boolean; className: string }) {
  const { t } = useTranslation('nav')
  const [i, setI] = useState(0)
  useEffect(() => {
    if (still || examples.length < 2) return
    const id = window.setInterval(() => setI((n) => (n + 1) % examples.length), 2920)
    return () => window.clearInterval(id)
  }, [still, examples.length])
  const text = t('search.try', { example: examples[still ? 0 : i % examples.length] ?? '' })
  return (
    <span aria-hidden="true" className={cn('pointer-events-none absolute inset-y-0 left-0 flex items-center overflow-hidden whitespace-nowrap', className)}>
      {still ? (
        text
      ) : (
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE_OUT } }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
            {text}
          </motion.span>
        </AnimatePresence>
      )}
    </span>
  )
}

interface Row {
  id: string
  hit?: SearchHit
  more?: { label: string; href: string }
}

/** The picked row's next step or Open: an option right after the row. */
interface Step {
  id: string
  label: string
  filled?: boolean
  go: () => void
}

export function CommandBar(props: CommandBarProps) {
  const { open, onClose, device } = props
  const reduce = !!useReducedMotion()
  const phone = device === 'phone'
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <AnimatePresence>
      {open && (
        <Dialog
          static
          open
          initialFocus={inputRef}
          onClose={onClose}
          // On a touch screen Headless UI skips initialFocus and focuses the dialog itself, so no keyboard comes up;
          // search wants the keyboard, so focus goes straight back to the field.
          onFocus={(e) => {
            if (e.target === e.currentTarget) inputRef.current?.focus({ preventScroll: true })
          }}
          className="relative z-[70]"
          data-command-bar=""
          data-search-surface=""
        >
          {!phone && (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: reduce ? 0 : 0.22, ease: EASE_OUT } }}
              exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.15 } }}
              className="fixed inset-0 bg-[rgb(var(--background-overlay)/0.24)]"
            />
          )}
          <DialogPanel
            as={motion.div}
            initial={phone ? { y: reduce ? 0 : '100%' } : { opacity: 0, scale: reduce ? 1 : 0.98 }}
            animate={phone ? { y: 0, transition: { duration: reduce ? 0 : 0.32, ease: EASE_SHEET } } : { opacity: 1, scale: 1, transition: { duration: reduce ? 0 : 0.22, ease: EASE_OUT } }}
            exit={phone ? { y: reduce ? 0 : '100%', opacity: reduce ? 0 : 1, transition: { duration: reduce ? 0 : 0.15 } } : { opacity: 0, transition: { duration: reduce ? 0 : 0.15 } }}
            style={device === 'desktop' && props.centerX ? { left: `max(16px, ${props.centerX - 310}px)` } : undefined}
            className={cn(
              'fixed flex flex-col overflow-hidden',
              phone && 'inset-0 bg-[rgb(var(--background-primary))] pt-[var(--safe-top,0px)]',
              device === 'ipad' && 'inset-x-4 top-10 max-h-[min(620px,calc(100dvh-80px))] rounded-[20px]',
              device === 'desktop' && 'left-[calc(50%-310px)] top-14 max-h-[min(560px,calc(100dvh-112px))] w-155 rounded-[20px]',
              !phone && 'bg-[rgb(var(--background-elevated))] shadow-[var(--shadow-popover)] dark:ring-[0.5px] dark:ring-[rgb(var(--separator))]',
            )}
          >
            <Body {...props} inputRef={inputRef} reduce={reduce} />
          </DialogPanel>
        </Dialog>
      )}
    </AnimatePresence>
  )
}

function Body({ device, query, onQuery, scope, examples, jobs = [], needs = [], recent = [], groups, status, noneHelp, onRetry, onChoose, onGo, onClose, initialActive, inputRef, reduce }: CommandBarProps & { inputRef: React.RefObject<HTMLInputElement | null>; reduce: boolean }) {
  const { t, i18n } = useTranslation('nav')
  const phone = device === 'phone'
  const touch = device !== 'desktop'
  const base = useId().replace(/:/g, '')
  const listId = `${base}-list`
  const typed = query.trim().length > 0

  // Focus the field before the shell releases its keyboard primer (search-store): removing the focused primer first
  // would leave focus on the dialog, with no keyboard and nowhere to type.
  useLayoutEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
  }, [inputRef])

  const rows: Row[] = useMemo(() => {
    const out: Row[] = []
    if (!typed) needs.forEach((hit, i) => out.push({ id: `${base}-n${i}`, hit }))
    else
      groups.forEach((g, gi) => {
        g.hits.forEach((hit, i) => out.push({ id: `${base}-g${gi}-${i}`, hit }))
        if (g.more) out.push({ id: `${base}-g${gi}-more`, more: g.more })
      })
    return out
  }, [typed, needs, groups, base])

  // The row with a next step, or a sentence, opens when picked: its next step and Open follow it as options of their own.
  const stepsOf = (row: Row): Step[] => {
    const hit = row.hit
    if (!typed || !hit || !(hit.say || hit.next)) return []
    const out: Step[] = []
    if (hit.next) out.push({ id: `${row.id}-next`, label: hit.next.label, filled: true, go: () => onGo(hit.next!.href, hit) })
    out.push({ id: `${row.id}-open`, label: t('search.open'), go: () => onChoose(hit) })
    return out
  }

  const [activeId, setActiveId] = useState<string | null>(initialActive != null ? (rows[initialActive]?.id ?? null) : null)
  useEffect(() => setActiveId(initialActive != null ? (rows[initialActive]?.id ?? null) : null), [query, initialActive]) // eslint-disable-line react-hooks/exhaustive-deps
  const openRow = rows.find((r) => activeId === r.id || activeId === `${r.id}-next` || activeId === `${r.id}-open`)
  const openSteps = openRow ? stepsOf(openRow) : []
  // What ↑ ↓ walk through: every row, and the open row's steps right after it.
  const nav = rows.flatMap((r) => (r === openRow ? [r.id, ...openSteps.map((s) => s.id)] : [r.id]))
  const activeRow = rows.find((r) => r.id === activeId)
  const activeStep = openSteps.find((s) => s.id === activeId)

  const choose = (row: Row | undefined) => {
    if (!row) return
    if (row.more) onGo(row.more.href)
    else if (row.hit) {
      if (!typed) onGo(row.hit.href, row.hit)
      else onChoose(row.hit)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!nav.length) return
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      const at = activeId ? nav.indexOf(activeId) : -1
      setActiveId(nav[at < 0 ? (step > 0 ? 0 : nav.length - 1) : (at + step + nav.length) % nav.length])
    } else if (e.key === 'Enter') {
      if (e.nativeEvent.isComposing) return
      e.preventDefault()
      if (activeStep) activeStep.go()
      else choose(activeRow ?? rows[0])
    } else if (e.key === 'Backspace' && !query && scope) {
      e.preventDefault()
      scope.onClear()
    } else if (e.key === 'Home' || e.key === 'End') {
      setActiveId(null)
    }
  }

  useEffect(() => {
    if (!activeId) return
    document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId])

  const count = rows.filter((r) => r.hit).length
  const n = (v: number) => new Intl.NumberFormat(i18n.language === 'ne' ? 'ne-NP' : 'en-US').format(v)
  const live = !typed ? '' : status?.kind === 'searching' ? '' : status?.kind === 'none' ? t('search.none', { query: status.query }) : t('search.count', { count, n: n(count) })

  // An option's name is its own visible text (title, detail, sentence), so what is read matches what is shown (WCAG 2.5.3).
  const hitRow = (row: Row, hit: SearchHit) => {
    const picked = openRow?.id === row.id
    const steps = picked ? openSteps : []
    const open = steps.length > 0
    return (
      <div key={row.id} role="none" className={cn('mx-1.5 rounded-[14px] text-[rgb(var(--text-primary))]', picked ? 'bg-[rgb(var(--tint-soft))]' : 'hover:bg-[rgb(var(--text-primary)/0.04)]')}>
        <div
          id={row.id}
          role="option"
          aria-selected={activeId === row.id}
          onClick={() => {
            if (hit.next && typed && !picked) setActiveId(row.id)
            else choose(row)
          }}
          onPointerDown={(e) => e.preventDefault()}
          className={cn('block cursor-pointer px-3', open ? 'pt-2' : 'py-2')}
        >
          <div className={cn('flex items-center gap-3', touch ? 'min-h-11' : 'min-h-9')}>
            <Lead hit={hit} touch={touch} on={picked} />
            <div className="min-w-0 flex-1">
              <div className={cn('text-phone-subhead leading-5 font-medium', picked && 'text-[rgb(var(--tint-ink))]')} data-clarity-mask={hit.person ? 'true' : undefined}>
                <Marked text={hit.title} query={typed ? query : ''} />
              </div>
              {hit.detail && (
                <div className={cn('truncate text-phone-footnote leading-4.5', hit.tone === 'warning' ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]')}>{hit.detail}</div>
              )}
            </div>
            {!open && <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" />}
          </div>
          {open && hit.say && (
            <motion.p initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }} className={cn('mb-0 mt-1.5 text-sm leading-5 text-[rgb(var(--text-primary))]', touch ? 'ml-12' : 'ml-10')}>
              {hit.say}
            </motion.p>
          )}
        </div>
        {open && (
          <motion.div
            role="none"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
            className={cn('flex gap-2 px-3 pb-3', touch ? 'pl-15' : 'pl-13', hit.say ? 'pt-2.5' : 'pt-2')}
          >
            {steps.map((s) => (
              <div
                key={s.id}
                id={s.id}
                role="option"
                aria-selected={activeId === s.id}
                aria-describedby={row.id}
                onClick={s.go}
                onPointerDown={(e) => e.preventDefault()}
                className={cn(
                  'inline-flex cursor-pointer items-center rounded-full font-semibold',
                  s.filled ? 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))]' : 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
                  touch ? 'h-11 px-4.5 text-phone-subhead' : 'h-8.5 px-3.5 text-sm',
                  activeId === s.id && 'outline-2 outline-offset-2 outline-[rgb(var(--border-focus))]',
                )}
              >
                {s.label}
              </div>
            ))}
          </motion.div>
        )}
      </div>
    )
  }

  const heading = (id: string, label: string) => (
    <div id={id} role="presentation" className="px-4.5 pb-1 pt-3.5 text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--text-secondary))]">
      {label}
    </div>
  )

  const field = (
    <div className={cn('relative flex flex-none items-center gap-2.5', phone ? 'mt-2 h-14 pl-4 pr-3' : 'h-15 px-4.5')}>
      <div className={cn('relative flex min-w-0 flex-1 items-center gap-2.5 self-stretch', phone && 'my-2 rounded-xl bg-[rgb(var(--background-tertiary))] px-2')}>
        <Search aria-hidden="true" className="h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" strokeWidth={2} />
        {scope && (
          <span className="inline-flex h-7.5 flex-none items-center gap-1 whitespace-nowrap rounded-full bg-[rgb(var(--tint-soft))] pl-3 pr-1 text-sm font-semibold leading-4.5 text-[rgb(var(--tint-ink))]">
            {scope.label}
            <button type="button" aria-label={t('search.clearScope')} onClick={() => { scope.onClear(); inputRef.current?.focus() }} className={cn('grid h-6 w-6 place-items-center rounded-full', FOCUS)}>
              <X aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
            </button>
          </span>
        )}
        <div className="relative flex h-full min-w-0 flex-1 items-center">
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId ?? undefined}
            aria-label={t('search.label')}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            maxLength={100}
            value={query}
            data-clarity-mask="true"
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={onKeyDown}
            className={cn('h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[rgb(var(--text-primary))] outline-none focus:ring-0', phone ? 'text-phone-body' : 'text-lg leading-6')}
          />
          {/* On the phone the hint sits on the field's background-tertiary fill, where only text-secondary reads at 4.5:1. */}
          {!query && <Hint examples={examples} still={reduce} className={phone ? 'text-phone-body text-[rgb(var(--text-secondary))]' : 'text-lg leading-6 text-[rgb(var(--text-tertiary))]'} />}
        </div>
      </div>
      {phone && (
        <button type="button" onClick={onClose} className={cn('h-11 flex-none pl-4.5 pr-1 text-phone-body text-[rgb(var(--tint))]', FOCUS)}>
          {t('search.cancel')}
        </button>
      )}
    </div>
  )

  let body: ReactNode
  if (!typed) {
    body = (
      <>
        {jobs.length > 0 && (
          <div role="group" aria-label={t('search.jobs')} className="flex flex-wrap gap-2 px-4 pb-0.5 pt-3.5">
            {jobs.map((j) => {
              const Icon = j.icon ?? FileText
              return (
                <button
                  key={j.key}
                  type="button"
                  onClick={() => onGo(j.href, j)}
                  className={cn('inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[rgb(var(--background-tertiary))] pl-3 pr-3.5 font-medium text-[rgb(var(--text-primary))] transition-colors duration-150 hover:bg-[rgb(var(--tint-soft))] hover:text-[rgb(var(--tint-ink))]', touch ? 'h-11 pl-3.5 pr-4 text-phone-subhead' : 'h-9 text-sm', FOCUS)}
                >
                  <Icon aria-hidden="true" className="h-5 w-5" strokeWidth={1.9} />
                  {j.title}
                </button>
              )
            })}
          </div>
        )}
        {needs.length > 0 && heading(`${base}-needs`, t('search.group.needs'))}
        <div id={listId} role="listbox" aria-labelledby={needs.length > 0 ? `${base}-needs` : undefined} aria-label={needs.length > 0 ? undefined : t('search.results')}>
          {rows.map((row) => row.hit && hitRow(row, row.hit))}
        </div>
        {recent.length > 0 && (
          <>
            {heading(`${base}-recent`, t('search.group.recent'))}
            <div role="group" aria-labelledby={`${base}-recent`} className="flex flex-wrap gap-2 px-4 pb-1 pt-1.5">
              {recent.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => onChoose(r)}
                  className={cn('inline-flex items-center gap-2 rounded-full pl-1 pr-3 text-sm text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--separator))] hover:bg-[rgb(var(--text-primary)/0.04)]', touch ? 'h-11' : 'h-9', FOCUS)}
                >
                  {r.person ? (
                    <Avatar name={r.title} src={r.person.picture} decorative className="h-7 w-7 flex-none text-2xs ring-0" />
                  ) : (
                    <span aria-hidden="true" className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                      <FileText className="h-4 w-4" strokeWidth={2} />
                    </span>
                  )}
                  <span data-clarity-mask={r.person ? 'true' : undefined}>{r.title}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </>
    )
  } else {
    let i = 0
    body = (
      <>
        <CrossFade token={groups.map((g) => g.id + g.hits.length).join()} reduce={reduce}>
          <div id={listId} role="listbox" aria-label={t('search.results')}>
            {groups.map((g, gi) => {
              const head = `${base}-h${gi}`
              return (
                <Fragment key={g.id}>
                  <div role="group" aria-labelledby={head}>
                    {heading(head, g.label)}
                    {g.hits.map(() => {
                      const row = rows[i++]
                      return hitRow(row, row.hit!)
                    })}
                    {g.more &&
                      (() => {
                        const row = rows[i++]
                        const picked = activeId === row.id
                        return (
                          <div
                            key={row.id}
                            id={row.id}
                            role="option"
                            aria-selected={picked}
                            onClick={() => choose(row)}
                            onPointerDown={(e) => e.preventDefault()}
                            className={cn('mx-1.5 inline-block cursor-pointer rounded-[14px] px-3 pb-0.5 pt-1.5 text-sm font-medium leading-5 text-[rgb(var(--tint-ink))]', picked && 'bg-[rgb(var(--tint-soft))]', touch && 'py-3')}
                          >
                            <span id={`${row.id}-t`}>{g.more.label}</span>
                          </div>
                        )
                      })()}
                  </div>
                </Fragment>
              )
            })}
          </div>
        </CrossFade>
        {status?.kind === 'searching' && (
          <div className="flex items-center gap-2 px-4.5 py-2.5 text-phone-footnote text-[rgb(var(--text-secondary))]">
            <Loader2 aria-hidden="true" className={cn('h-4 w-4', !reduce && 'animate-spin')} />
            {status.text}
          </div>
        )}
        {status?.kind === 'none' && (
          <div className="px-4.5 pb-3.5 pt-5.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">
            {t('search.none', { query: status.query })}
            <span className="mt-0.5 block text-sm text-[rgb(var(--text-secondary))]">{noneHelp ?? t('search.noneHelp')}</span>
          </div>
        )}
        {status?.kind === 'failed' && (
          <div role="alert" className="px-4.5 pb-3.5 pt-5.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">
            {t('search.failed')}
            <span className="mt-0.5 block text-sm text-[rgb(var(--text-secondary))]">
              {t('search.failedHelp')}{' '}
              <button type="button" onClick={onRetry} className={cn('font-medium text-[rgb(var(--tint-ink))]', FOCUS)}>
                {t('search.retry')}
              </button>
            </span>
          </div>
        )}
        {status?.kind === 'offline' && (
          <div className="px-4.5 pb-3.5 pt-5.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-primary))]">
            {t('search.offline')}
            <span className="mt-0.5 block text-sm text-[rgb(var(--text-secondary))]">{t('search.offlineHelp')}</span>
          </div>
        )}
      </>
    )
  }

  return (
    <>
      <DialogTitle className="sr-only">{t('search.title')}</DialogTitle>
      {field}
      <div className={cn('min-h-0 flex-auto overflow-y-auto overscroll-contain pb-2.5', !phone && 'border-t-[0.5px] border-[rgb(var(--separator))]')}>{body}</div>
      <span className="sr-only" role="status" aria-live="polite">
        {live}
      </span>
    </>
  )
}

/**
 * New results cross-fade from 60% in 150ms (M-10: never fly in or stagger). Web Animations, so the resting style is
 * always full opacity even if a frame is missed.
 */
function CrossFade({ token, reduce, children }: { token: string; reduce: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (reduce) return
    ref.current?.animate?.([{ opacity: 0.6 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' })
  }, [token, reduce])
  return <div ref={ref}>{children}</div>
}

/** Shown while a slow source reads: only after 400ms, so a quick answer never flickers. */
export function useSlowFlag(busy: boolean, ms = 400): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!busy) {
      setSlow(false)
      return
    }
    const id = window.setTimeout(() => setSlow(true), ms)
    return () => window.clearTimeout(id)
  }, [busy, ms])
  return slow
}
