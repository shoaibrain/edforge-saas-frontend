/** Pieces of a pulse band shared by Settings home and Users & access. */
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

export type Part = { value: number; className: string }

/** A share bar with its parts named for screen readers. */
export function ShareBar({ parts, label }: { parts: Part[]; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0)
  return (
    <span role="img" aria-label={label} className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]">
      {total > 0 &&
        parts
          .filter((p) => p.value > 0)
          .map((p, i) => <span key={i} className={cn('block h-full grow basis-0', p.className)} style={{ flexGrow: p.value }} />)}
    </span>
  )
}

export function CheckFlag({
  to,
  search,
  tone,
  children,
}: {
  to: string
  /** An object, or a function of the current search (to keep what the page already shows). */
  search?: Record<string, string> | ((prev: Record<string, unknown>) => Record<string, unknown>)
  tone: 'gold' | 'red'
  children: ReactNode
}) {
  return (
    <Link
      to={to}
      search={search as never}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold no-underline hover:shadow-[inset_0_0_0_1px_currentColor]',
        tone === 'gold'
          ? 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]'
          : 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
      )}
    >
      {children}
    </Link>
  )
}

export function GoLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="text-sm font-semibold text-[rgb(var(--crayon-teal-ink))]">
      {children}
    </Link>
  )
}

