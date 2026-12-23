/**
 * The phone list's thin line (DT-5, design 2.0.1): under the large title, the
 * list's search (only while the dock's search circle is not the page's search,
 * DK-13) and one Show button that says in words what the list shows. Show
 * opens the Show sheet: the status presets as one choice, then each filter's
 * values as chips. Choices apply at once and the list redraws behind the
 * sheet; the foot says what will show.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { Check, Search, SlidersHorizontal, X } from 'lucide-react'
import { cn, focusRing } from '../../utils'
import type { TableLabels } from './labels'
import type { SheetChoice, TableSheet } from './sheet'
import type { TableUrlState } from './url-state'

interface Preset {
  value: string | undefined
  label: string
  n?: number
}

interface ShowState {
  presets: Preset[]
  on: Preset | null
  broad: Preset | null
  picked: string[]
  waiting: Preset[]
  filtered: boolean
}

/** What the list shows: the chosen preset, the one that holds the most, the filter values picked and the work waiting. */
function readShow<Row>(sheet: TableSheet<Row>, url: TableUrlState, counts?: Readonly<Record<string, number>>): ShowState {
  const p = sheet.presets
  const all: Preset | null = p ? { value: undefined, label: p.all, n: counts?.[''] } : null
  const of = (c: SheetChoice): Preset => ({ value: c.value, label: c.label, n: counts?.[c.value] })
  const presets: Preset[] = p
    ? [
        ...(p.allAt === 'last' ? [] : [all!]),
        ...p.choices.map(of),
        ...(p.alert ? [of(p.alert)] : []),
        ...(p.after ?? []).map(of),
        ...(p.allAt === 'last' ? [all!] : []),
      ]
    : []
  const on = presets.find((x) => x.value === url.preset) ?? all
  const broad = presets.reduce<Preset | null>((a, x) => (!a || (x.n ?? 0) > (a.n ?? 0) ? x : a), null) ?? all
  const picked = (sheet.filters ?? []).flatMap((f) => {
    const v = url.filter(f.key)
    if (!v) return []
    return [f.choices.find((c) => c.value === v)?.label ?? v]
  })
  const waiting = presets.filter((x) => x !== on && !!x.n && x.value !== undefined && (p?.waiting ?? []).includes(x.value))
  return { presets, on, broad, picked, waiting, filtered: (!!on && !!broad && on !== broad) || picked.length > 0 }
}

function subscribeOnline(fn: () => void) {
  window.addEventListener('online', fn)
  window.addEventListener('offline', fn)
  return () => {
    window.removeEventListener('online', fn)
    window.removeEventListener('offline', fn)
  }
}
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

const dot = <i aria-hidden="true" className="h-1.75 w-1.75 flex-none rounded-full bg-state-warning-fg" />

export interface PhoneLineProps<Row> {
  sheet: TableSheet<Row>
  url: TableUrlState
  labels: TableLabels
  counts?: Readonly<Record<string, number>>
  /** Rows matching the search and filters, when the server counts them. */
  matching?: number
  /** Rows on hand that match. */
  shown: number
  /** The list's own search field, or nothing while the dock's search is the page's. */
  search: ReactNode
}

export function PhoneLine<Row>({ sheet, url, labels, counts, matching, shown, search }: PhoneLineProps<Row>) {
  const [open, setOpen] = useState(false)
  const r = readShow(sheet, url, counts)
  const noun = sheet.noun
  const fmt = labels.formatNumber
  const hasShow = !!r.on || (sheet.filters?.length ?? 0) > 0

  const lead = !!r.on && !(r.picked.length > 0 && r.on === r.broad)
  const say =
    (r.on ? r.on.label + (r.on.n !== undefined && !r.picked.length ? `, ${fmt(r.on.n)}` : '') : '') +
    (r.picked.length ? `, ${r.picked.join(', ')}` : '') +
    (r.filtered && r.broad?.n !== undefined && !r.picked.length ? labels.ofTotal(r.broad.n) : '') +
    (r.waiting.length ? `. ${r.waiting.map((p) => `${p.label} ${fmt(p.n!)}`).join(', ')}` : '')

  const clearAll = () => {
    const keep: Record<string, string | string[]> = {}
    const keys = new Set([...(sheet.filters ?? []).map((f) => f.key), ...(sheet.presets ? [sheet.presets.key] : [])])
    for (const [k, v] of Object.entries(url.query.filters)) if (!keys.has(k) && v !== undefined) keep[k] = v
    if (sheet.presets && r.broad?.value) keep[sheet.presets.key] = r.broad.value
    url.set({ filters: keep })
  }

  return (
    <>
      {search}
      {hasShow && (
        <span className={cn('inline-flex h-9 min-w-0 flex-none items-center rounded-full transition-colors duration-150', !search && 'max-w-full', search && 'max-w-[64%]', r.filtered ? 'bg-tint-soft text-tint-ink' : 'bg-background-tertiary text-text-primary')}>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={labels.showSay(say)}
            onClick={() => setOpen(true)}
            className={cn(
              'relative inline-flex h-9 min-w-0 items-center gap-1.5 whitespace-nowrap border-0 bg-transparent ps-2.5 font-sans text-sm font-medium text-current after:absolute after:inset-x-0 after:-inset-y-1.5 active:scale-[.96] motion-reduce:active:scale-100',
              r.filtered ? 'pe-1' : 'pe-3',
              focusRing,
            )}
          >
            <SlidersHorizontal className="h-4 w-4 flex-none" aria-hidden="true" />
            <span className="min-w-0 truncate">
              {lead && r.on!.label}
              {lead && !r.picked.length && r.on!.n !== undefined && (
                <>
                  {' '}
                  <b className={cn('font-semibold tabular-nums', r.filtered && 'text-tint-ink')}>{fmt(r.on!.n)}</b>
                </>
              )}
              {r.picked.length > 0 && (lead ? ' · ' : '') + r.picked.join(' · ')}
            </span>
            {r.waiting.length > 0 && dot}
          </button>
          {r.filtered && (
            <button
              type="button"
              aria-label={labels.showAllOf(r.broad?.n, noun)}
              onClick={clearAll}
              className={cn('relative grid h-9 w-8 flex-none place-items-center rounded-full border-0 bg-transparent text-current after:absolute after:inset-x-0 after:-inset-y-1.5 active:scale-[.96] motion-reduce:active:scale-100', focusRing)}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </span>
      )}
      {open && <ShowSheet sheet={sheet} url={url} labels={labels} counts={counts} matching={matching} shown={shown} onClose={() => setOpen(false)} />}
    </>
  )
}

/** The line's own search pill (36px, a 15px field), drawn only while the dock does not own search. */
export function LineSearch({ children }: { children: ReactNode }) {
  return (
    <label className="relative flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-full bg-background-tertiary pe-3 ps-2.5 text-text-secondary after:absolute after:inset-x-0 after:-inset-y-1.5 focus-within:ring-2 focus-within:ring-[rgb(var(--border-focus))]">
      <Search className="h-4 w-4 flex-none" aria-hidden="true" />
      {children}
    </label>
  )
}

interface ShowSheetProps<Row> {
  sheet: TableSheet<Row>
  url: TableUrlState
  labels: TableLabels
  counts?: Readonly<Record<string, number>>
  matching?: number
  shown: number
  onClose: () => void
}

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function ShowSheet<Row>({ sheet, url, labels, counts, matching, shown, onClose }: ShowSheetProps<Row>) {
  const r = readShow(sheet, url, counts)
  const noun = sheet.noun
  const fmt = labels.formatNumber
  const offline = useSyncExternalStore(subscribeOnline, isOffline, () => false)
  const panel = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const leaving = useRef(false)

  // The chosen preset takes the focus (or Close, with no presets), once the dialog has taken it for itself.
  useEffect(() => {
    const id = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    if (reduced()) return
    panel.current?.animate?.([{ transform: 'translateY(105%)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
    scrim.current?.animate?.([{ opacity: 0 }, {}], { duration: 320, easing: 'cubic-bezier(0, 0, 0.2, 1)' })
  }, [])

  const close = () => {
    if (leaving.current) return
    leaving.current = true
    const p = panel.current
    if (!p || reduced() || !p.animate) return onClose()
    const from = p.style.transform || 'none'
    p.animate([{ transform: from }, { transform: 'translateY(105%)' }], { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' })
    const a = scrim.current?.animate?.([{}, { opacity: 0 }], { duration: 220, fill: 'forwards' })
    setTimeout(onClose, 220)
    return a
  }

  // The sheet follows the finger from the grabber or the header; past a third of its height, or with a flick, it closes.
  const drag = useRef<{ y0: number; t0: number; dy: number } | null>(null)
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button') || reduced()) return
    drag.current = { y0: e.clientY, t0: e.timeStamp, dy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    const p = panel.current
    if (!d || !p) return
    d.dy = Math.max(0, e.clientY - d.y0)
    p.style.transform = `translateY(${d.dy}px)`
    if (scrim.current) scrim.current.style.opacity = String(Math.max(0, 1 - d.dy / p.offsetHeight))
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    const p = panel.current
    drag.current = null
    if (!d || !p) return
    const v = d.dy / Math.max(1, e.timeStamp - d.t0)
    if (d.dy > p.offsetHeight / 3 || v > 0.6) close()
    else {
      p.animate?.([{ transform: p.style.transform }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
      p.style.transform = ''
      if (scrim.current) scrim.current.style.opacity = ''
    }
  }

  const presetOn = r.on
  const value = r.picked.length ? matching : presetOn?.n
  const known = value !== undefined
  const lead = !!presetOn && !(r.picked.length > 0 && presetOn === r.broad)
  const sumWords = [lead ? presetOn!.label : '', ...r.picked].filter(Boolean).join(' · ')
  const go = !r.filtered ? labels.done : known ? labels.showN(value!, noun) : shown === 0 ? labels.nothingMatches : labels.showThese(noun)

  return (
    <Dialog open onClose={close} className="fixed inset-0 z-50">
      <div ref={scrim} aria-hidden="true" className="fixed inset-0 bg-[rgb(var(--background-overlay))] opacity-32 transition-opacity duration-150 dark:opacity-56" onClick={close} />
      <DialogPanel
        ref={panel}
        data-show-sheet=""
        className="fixed bottom-2 left-2 right-2 flex max-h-[calc(92dvh-8px)] touch-none flex-col overflow-hidden rounded-sheet bg-background-secondary shadow-modal"
      >
        <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} className="cursor-grab">
          <div aria-hidden="true" className="mx-auto mt-2 h-1.25 w-9 rounded-[3px] bg-separator" />
          <div className="flex items-center gap-2 pb-1 pe-3 ps-5 pt-2.5">
            <div className="min-w-0 flex-1">
              <DialogTitle className="m-0 font-[family-name:var(--font-display)] text-phone-title2 font-semibold leading-7 text-text-primary">{labels.show}</DialogTitle>
              {r.waiting.length > 0 && (
                <p className="mt-0.5 mb-0 flex items-center gap-1.5 text-phone-footnote leading-4.5 text-text-secondary">
                  {dot}
                  {labels.waiting(r.waiting.map((p) => `${p.label} ${fmt(p.n!)}`).join(', '), r.waiting.length)}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={close}
              aria-label={labels.close}
              data-autofocus={!presetOn || undefined}
              className={cn('relative grid h-11 w-11 place-items-center rounded-full border-0 bg-background-tertiary text-text-secondary', focusRing)}
            >
              <X className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-4 pb-4 pt-1">
          {r.presets.length > 0 && (
            <div role="radiogroup" aria-label={labels.showWhich(noun)} className="overflow-hidden rounded-xl bg-background-primary">
              {r.presets.map((p) => {
                const on = p === presetOn
                const waits = !on && r.waiting.includes(p)
                return (
                  <button
                    key={p.value ?? ''}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    data-autofocus={on || undefined}
                    onClick={() => url.setPreset(p.value)}
                    className={cn(
                      'flex min-h-12 w-full items-center gap-2.5 border-0 bg-transparent pe-4 ps-3 text-left font-sans text-base leading-5.5 text-text-primary active:bg-background-tertiary [&+&]:shadow-[inset_0_0.5px_0_rgb(var(--separator))]',
                      focusRing,
                    )}
                  >
                    <span className="grid w-5 flex-none place-items-center text-tint-ink">{on && <Check className="h-4 w-4" aria-hidden="true" />}</span>
                    <span className={cn('min-w-0 flex-1', on && 'font-semibold')}>{p.label}</span>
                    {waits && dot}
                    {p.n !== undefined && <b className={cn('font-medium tabular-nums', p.n === 0 ? 'text-text-tertiary' : 'text-text-secondary')}>{fmt(p.n)}</b>}
                  </button>
                )
              })}
            </div>
          )}
          {(sheet.filters ?? []).map((f, i) => {
            const cur = url.filter(f.key)
            const id = `show-${sheet.id}-${f.key}`
            const chip = (v: string | undefined, label: string) => (
              <button
                key={v ?? ''}
                type="button"
                role="radio"
                aria-checked={cur === v}
                onClick={() => url.setFilter(f.key, v)}
                className={cn(
                  'relative h-9 min-w-12 rounded-full border-0 px-3.5 font-sans text-sm font-medium after:absolute after:inset-x-0 after:-inset-y-1 active:scale-[.96] motion-reduce:active:scale-100',
                  cur === v ? 'bg-tint-soft text-tint-ink' : 'bg-background-primary text-text-primary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]',
                  focusRing,
                )}
              >
                {label}
              </button>
            )
            return (
              <div key={f.key} className={cn((r.presets.length > 0 || i > 0) && 'mt-5')}>
                <h3 id={id} className="mx-1 mb-2 mt-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">
                  {f.label}
                </h3>
                <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2">
                  {chip(undefined, f.all)}
                  {f.choices.map((c) => chip(c.value, c.label))}
                </div>
              </div>
            )
          })}
        </div>
        <div className="flex flex-col gap-2.5 border-0 border-t-[0.5px] border-solid border-separator bg-background-secondary px-4 pb-4 pt-3">
          {(r.filtered || offline) && (
            <p aria-live="polite" className="m-0 text-sm leading-5 text-text-secondary">
              {r.filtered && (
                <>
                  <b className="font-semibold text-text-primary">{sumWords}</b>
                  {known && r.broad?.n !== undefined && `, ${fmt(value!)}${labels.ofTotal(r.broad.n)}`}
                </>
              )}
              {r.filtered && offline && <br />}
              {offline && <span className="text-state-warning-fg">{labels.offlineCounts}</span>}
            </p>
          )}
          <button
            type="button"
            onClick={close}
            disabled={shown === 0 && !known && r.filtered}
            className={cn('h-12.5 w-full rounded-full border-0 bg-tint px-4 font-sans text-base font-semibold text-on-tint disabled:cursor-default disabled:opacity-50', focusRing)}
          >
            {go}
          </button>
        </div>
      </DialogPanel>
    </Dialog>
  )
}
