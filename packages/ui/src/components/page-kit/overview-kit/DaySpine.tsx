/**
 * The day in its real shape (rulebook 5.1, OV-1, TD-6): a rail of the bell's
 * rows filled to now, each problem hung on its hour. The now row carries the
 * time and the minutes to the bell; its rail fills to the minute and a red
 * tick marks now. Quiet rows say so in one gray line (T-6). The kit draws;
 * the page decides what hangs where (pages/v2/today/model). A phone, and a
 * column as narrow as one, put the time over the cards (`narrow-day:`).
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { cn } from '../../../utils'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { Skeleton } from '../../Skeleton'

export type SpineState = 'past' | 'now' | 'next' | 'brk' | 'later' | 'end'

export interface SpineItem {
  key: string
  title: ReactNode
  sub?: ReactNode
  /** The item's own time when it isn't the row's ("2:45 PM"). */
  at?: ReactNode
  tone?: 'warning'
  /** The item's one button, drawn by the page (filled for the page's one filled button, P-2). */
  action?: ReactNode
  /** What the card holds in place of its words and button: requests decided on the row. */
  body?: ReactNode
}

export interface SpineRowView {
  key: string
  /** The row's time, already in the school's words ("10:15 AM"). */
  time: ReactNode
  name: ReactNode
  st: SpineState
  /** Percent through the now row. */
  p?: number
  /** On the now row: "10:48 AM" and "Bell in 12 min". */
  now?: { time: ReactNode; bell: ReactNode }
  quiet?: ReactNode
  items: readonly SpineItem[]
}

export interface DaySpineProps {
  label: string
  rows: readonly SpineRowView[]
  /** Screen-reader word after the now row's name (", now"). */
  nowWord: string
  className?: string
}

const DOT: Record<SpineState, string> = {
  past: 'top-4.75 h-2.5 w-2.5 -ml-[5px] bg-[color-mix(in_srgb,rgb(var(--text-tertiary))_60%,rgb(var(--background-primary)))] narrow-day:top-4.25',
  now: 'top-4.25 h-3.5 w-3.5 -ml-[7px] bg-tint shadow-[0_0_0_4px_rgb(var(--tint-soft))] narrow-day:top-3.75',
  next: 'top-4.75 h-2.5 w-2.5 -ml-[5px] bg-background-primary shadow-[inset_0_0_0_2px_rgb(var(--separator))] narrow-day:top-4.25',
  brk: 'top-5 h-2 w-2 -ml-1 bg-background-primary shadow-[inset_0_0_0_2px_rgb(var(--separator))] narrow-day:top-4.5',
  later: 'top-5 h-2 w-2 -ml-1 bg-background-primary shadow-[inset_0_0_0_2px_rgb(var(--separator))] narrow-day:top-4.5',
  end: 'top-4.75 h-2.5 w-2.5 -ml-[5px] bg-background-primary shadow-[inset_0_0_0_2px_rgb(var(--separator))] narrow-day:top-4.25',
}

/** The now dot breathes (kit.css dy-pulse: ease-out on each half), and stops the moment Reduce Motion turns on. */
function useBreath() {
  const ref = useRef<HTMLElement>(null)
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  useEffect(() => {
    const el = ref.current
    if (!el || typeof el.animate !== 'function' || still) return
    const ring = (n: number) => `0 0 0 ${n}px rgb(var(--tint-soft))`
    const ease = 'cubic-bezier(0.16, 1, 0.3, 1)'
    const a = el.animate(
      [{ boxShadow: ring(4), easing: ease }, { boxShadow: ring(7), easing: ease }, { boxShadow: ring(4) }],
      { duration: 2400, iterations: Infinity },
    )
    return () => a.cancel()
  }, [still])
  return ref
}

function NowDot() {
  const ref = useBreath()
  return <i ref={ref} className={cn('absolute left-1/2 rounded-full', DOT.now)} />
}

function Item({ it, st }: { it: SpineItem; st: SpineState }) {
  const flat = st === 'later' || st === 'next'
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3.5 rounded-[var(--radius-md)] bg-background-secondary px-4 py-3 shadow-[var(--shadow-raised)] narrow-day:flex-col narrow-day:flex-nowrap narrow-day:items-stretch narrow-day:gap-2.5',
        flat && 'bg-transparent px-0 py-1 shadow-none narrow-day:py-0.5',
        st === 'now' && '[&+&]:bg-transparent [&+&]:px-4 [&+&]:py-1 [&+&]:shadow-none narrow-day:[&+&]:px-0 narrow-day:[&+&]:py-0.5',
      )}
    >
      {it.body ? <div className="min-w-0 flex-1">{it.body}</div> : <>
      {/* With no room beside the words, the button goes under them. */}
      <div className="min-w-0 flex-1 basis-60 narrow-day:basis-auto">
        {it.at && <span className="float-right ml-3 text-phone-footnote leading-4.5 tabular-nums text-text-secondary">{it.at}</span>}
        <b className={cn('block text-phone-subhead leading-5.25', flat ? 'font-medium' : 'font-semibold', it.tone === 'warning' && 'text-state-warning-fg')}>{it.title}</b>
        {it.sub && <span className={cn('mt-px block text-phone-footnote leading-4.5', it.tone === 'warning' ? 'text-state-warning-fg' : 'text-text-secondary')}>{it.sub}</span>}
      </div>
      {it.action && <div className="flex-none narrow-day:[&>*]:w-full narrow-day:[&>*]:justify-center">{it.action}</div>}
      </>}
    </div>
  )
}

export function DaySpine({ label, rows, nowWord, className }: DaySpineProps) {
  return (
    <section aria-label={label} className={cn('@container/day', className)}>
      <ol className="m-0 list-none p-0">
        {rows.map((r, i) => {
          const first = i === 0
          const last = i === rows.length - 1
          const style = r.p != null ? ({ '--p': `${r.p}%` } as CSSProperties) : undefined
          return (
            <li
              key={r.key}
              style={style}
              className={cn(
                'relative grid grid-cols-[112px_20px_minmax(0,1fr)] gap-x-3.5 narrow-day:grid-cols-[16px_minmax(0,1fr)] narrow-day:gap-x-3',
                r.st === 'now' && 'min-h-29 narrow-day:min-h-0',
              )}
            >
              <div
                className={cn(
                  'pb-4.5 pt-3.5 text-right narrow-day:col-start-2 narrow-day:row-start-1 narrow-day:flex narrow-day:flex-wrap narrow-day:items-baseline narrow-day:gap-x-2 narrow-day:pb-0 narrow-day:pt-3 narrow-day:text-left',
                  r.st === 'now' && 'relative narrow-day:static',
                )}
              >
                <b className="block whitespace-nowrap text-phone-subhead font-semibold leading-5 tabular-nums narrow-day:inline narrow-day:text-sm">{r.time}</b>
                <span className="block text-phone-footnote leading-4.5 text-text-secondary narrow-day:inline">{r.name}</span>
                {r.st === 'now' && r.now && (
                  <>
                    <span className="sr-only">{nowWord}</span>
                    <em className="absolute right-0 top-[max(56px,calc(var(--p)-9px))] whitespace-nowrap text-phone-footnote font-bold not-italic leading-4.5 tabular-nums text-state-danger-fg narrow-day:static narrow-day:mt-0.5 narrow-day:basis-full">
                      {r.now.time}
                      <small className="block text-xs font-medium leading-4 narrow-day:ml-1.5 narrow-day:inline">{r.now.bell}</small>
                    </em>
                  </>
                )}
              </div>
              <div aria-hidden="true" className="relative narrow-day:col-start-1 narrow-day:row-span-2 narrow-day:row-start-1">
                <span
                  className={cn(
                    'absolute bottom-0 left-1/2 top-0 -ml-px w-0.5 bg-separator',
                    first && 'top-5',
                    last && 'bottom-[calc(100%-22px)]',
                    r.st === 'past' && 'bg-[color-mix(in_srgb,rgb(var(--text-tertiary))_60%,transparent)]',
                    r.st === 'now' && 'bg-transparent bg-[linear-gradient(rgb(var(--tint))_var(--p),rgb(var(--separator))_var(--p))]',
                  )}
                />
                {r.st === 'now' ? <NowDot /> : <i className={cn('absolute left-1/2 rounded-full', DOT[r.st])} />}
                {r.st === 'now' && <span className="absolute left-1/2 top-[var(--p)] -ml-1.5 -mt-px h-0.5 w-3 rounded-[1px] bg-state-danger-fg" />}
              </div>
              <div className={cn('flex min-w-0 flex-col gap-2 pb-3.5 pt-2.5 narrow-day:col-start-2 narrow-day:row-start-2 narrow-day:pt-2', r.st === 'now' && 'pb-5.5')}>
                {r.quiet && (
                  <p className={cn('mb-0 mt-1 text-phone-subhead text-text-secondary', r.st !== 'now' && r.st !== 'next' && 'text-sm', 'leading-5.5')}>{r.quiet}</p>
                )}
                {r.items.map((it) => (
                  <Item key={it.key} it={it} st={r.st} />
                ))}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

const SKELETON_LINES = ['62%', '48%', '70%', '54%']

/** Loading keeps the day's shape (today.js leadSkel): six hours on the rail, the first two with a card. */
export function DaySpineSkeleton({ className }: { className?: string }) {
  return (
    <section aria-hidden="true" className={cn('@container/day', className)}>
      <ol className="m-0 list-none p-0">
        {SKELETON_LINES.concat('', '').map((_, i) => (
          <li
            key={i}
            className="relative grid grid-cols-[112px_20px_minmax(0,1fr)] gap-x-3.5 narrow-day:grid-cols-[16px_minmax(0,1fr)] narrow-day:gap-x-3"
          >
            <div className="flex flex-col items-end gap-1.5 pb-4.5 pt-3.5 narrow-day:col-start-2 narrow-day:row-start-1 narrow-day:flex-row narrow-day:items-center narrow-day:pb-0 narrow-day:pt-3">
              <Skeleton className="w-16" />
              <Skeleton className="h-3 w-12" />
            </div>
            <div className="relative narrow-day:col-start-1 narrow-day:row-span-2 narrow-day:row-start-1">
              <span className={cn('absolute bottom-0 left-1/2 top-0 -ml-px w-0.5 bg-separator', i === 0 && 'top-5', i === 5 && 'bottom-[calc(100%-22px)]')} />
              <i className={cn('absolute left-1/2 rounded-full', DOT.later)} />
            </div>
            <div className="flex min-w-0 flex-col gap-2 pb-3.5 pt-3.5 narrow-day:col-start-2 narrow-day:row-start-2 narrow-day:pt-2">
              {i < 2 ? (
                <div className="flex items-center gap-3.5 rounded-[var(--radius-md)] bg-background-secondary px-4 py-3 shadow-[var(--shadow-raised)]">
                  <span className="flex flex-1 flex-col gap-1.5">
                    <Skeleton style={{ width: '56%' }} />
                    <Skeleton className="h-3" style={{ width: '38%' }} />
                  </span>
                  <Skeleton className="h-8 w-30 narrow-day:hidden" />
                </div>
              ) : (
                <Skeleton style={{ width: SKELETON_LINES[i - 2] }} />
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
