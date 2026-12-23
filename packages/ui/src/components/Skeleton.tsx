/**
 * Skeleton building blocks (M-14). A page builds its skeleton from the same
 * parts it shows when loaded: rows at the row height, avatar circles, title
 * bars and band figures, so nothing jumps when the data arrives. Every piece
 * is a flat `background-tertiary` fill: no shimmer and no pulse. The region
 * around them says it is loading (SkeletonStatus, or LoadingState after its
 * 400ms pause).
 */

import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../utils'

interface SkeletonProps {
  className?: string
  style?: CSSProperties
}

/** One bar: 14px tall, radius 6, by default. Size it with classes or `style`. */
export function Skeleton({ className, style }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      data-skeleton=""
      style={style}
      className={cn('block h-3.5 rounded-[6px] bg-[rgb(var(--background-tertiary))]', className)}
    />
  )
}

interface SkeletonStatusProps {
  label?: string
  className?: string
  children: ReactNode
}

/** Marks a group of skeleton pieces as one loading region for assistive tech. */
export function SkeletonStatus({ label = 'Loading', className, children }: SkeletonStatusProps) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

const avatarSizes = {
  sm: 'size-8',
  md: 'size-9',
  lg: 'size-10',
} as const

interface SkeletonAvatarProps {
  size?: keyof typeof avatarSizes
  shape?: 'circle' | 'rounded'
  className?: string
}

/** The avatar circle a row leads with (a rounded square for a tile lead). */
export function SkeletonAvatar({ size = 'lg', shape = 'circle', className }: SkeletonAvatarProps) {
  return (
    <Skeleton
      className={cn('flex-none', avatarSizes[size], shape === 'circle' ? 'rounded-full' : 'rounded-[10px]', className)}
    />
  )
}

/** A title bar at the height of a `title-2` line (or `title-1` with size="title-1"). */
export function SkeletonTitle({ size = 'title-2', width = '40%', className }: { size?: 'title-1' | 'title-2'; width?: string; className?: string }) {
  return <Skeleton className={cn(size === 'title-1' ? 'h-6.5' : 'h-5.5', className)} style={{ width }} />
}

/** A band figure: the figure bar over its caption bar. */
export function SkeletonFigure({ width = '96px', className }: { width?: string; className?: string }) {
  return (
    <span className={cn('flex flex-col gap-2', className)}>
      <Skeleton className="h-7" style={{ width }} />
      <Skeleton className="h-3" style={{ width: '72px' }} />
    </span>
  )
}

interface SkeletonRowProps {
  /** Which row of a list this is; varies the bar widths so the list reads as a list. */
  index?: number
  /** The lead: an avatar circle (default), a tile square, or none. */
  lead?: 'avatar' | 'tile' | 'none'
  /** Show the trailing value bar (rows on iPad and desktop). */
  value?: boolean
  /**
   * Which kit row this stands for. `varied` (Academics lists): 40px lead, widths
   * that change row to row. `today` (Today and Shell lists): 36px lead, 52% and
   * 34% bars, a 56px value. `people` (People lists): 40px circle, 46% and 30%
   * bars, a 60px value. @default 'varied'
   */
  kind?: 'varied' | 'today' | 'people'
  className?: string
}

const rowShapes = {
  today: { lead: 'size-9', gap: 'gap-1.5', first: '52%', second: '34%', value: 'h-3 w-14' },
  people: { lead: 'size-10', gap: 'gap-1.5', first: '46%', second: '30%', value: 'h-3 w-15' },
} as const

/** One list row at the list's row height (56px): lead, two lines, a value. */
export function SkeletonRow({ index = 0, lead = 'avatar', value = true, kind = 'varied', className }: SkeletonRowProps) {
  if (kind !== 'varied') {
    const shape = rowShapes[kind]
    return (
      <div className={cn('flex min-h-14 items-center gap-3 py-2 pr-3.5 pl-4 touch:min-h-15', className)}>
        {lead === 'none' ? null : (
          <Skeleton className={cn('flex-none', shape.lead, lead === 'tile' ? 'rounded-[10px]' : 'rounded-full')} />
        )}
        <span className={cn('flex min-w-0 flex-1 flex-col', shape.gap)}>
          <Skeleton style={{ width: shape.first }} />
          <Skeleton className="h-3" style={{ width: shape.second }} />
        </span>
        {value ? <Skeleton className={shape.value} /> : null}
      </div>
    )
  }
  return (
    <div className={cn('flex min-h-14 items-center gap-3 px-4 py-2', className)}>
      {lead === 'none' ? null : <SkeletonAvatar shape={lead === 'tile' ? 'rounded' : 'circle'} />}
      <span className="flex min-w-0 flex-1 flex-col gap-2">
        <Skeleton style={{ width: `${50 + ((index * 13) % 35)}%` }} />
        <Skeleton className="h-3" style={{ width: `${30 + ((index * 7) % 25)}%` }} />
      </span>
      {value ? <Skeleton className="w-16" /> : null}
    </div>
  )
}

interface SkeletonRowsProps extends Omit<SkeletonRowProps, 'index'> {
  rows?: number
}

/** A list group of skeleton rows on the page's paper, separated as the real list is. */
export function SkeletonRows({ rows = 8, className, ...row }: SkeletonRowsProps) {
  return (
    <div
      data-surface=""
      className={cn(
        'ef-skrows overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))] [&>*+*]:border-t-[0.5px] [&>*+*]:border-[rgb(var(--separator))]',
        className,
      )}
    >
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonRow key={i} index={i} {...row} />
      ))}
    </div>
  )
}

/** Faint widths for a header or toolbar line: one bar per entry. */
export function SkeletonLine({ widths, className }: { widths: string[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {widths.map((width, i) => (
        <Skeleton key={i} className="h-8 rounded-[16px]" style={{ width }} />
      ))}
    </div>
  )
}
