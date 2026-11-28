/**
 * Cards that each say one thing to do now (canvas `gc-now`/`gc-card`): a
 * tone dot, a title, one sentence and one action. A card is a link when it
 * has `href`, a button when it has `onClick`.
 */
import type { ReactNode } from 'react'
import { cn, focusRing } from '../../utils'
import type { PulseTone } from './Pulse'

export interface TodoCard {
  id: string
  tone: PulseTone
  title: ReactNode
  body: ReactNode
  cta: ReactNode
  href?: string
  onClick?: () => void
}

const DOT: Record<PulseTone, string> = {
  blue: 'bg-[rgb(var(--crayon-blue))]',
  violet: 'bg-[rgb(var(--crayon-violet))]',
  orange: 'bg-[rgb(var(--crayon-orange))]',
  teal: 'bg-[rgb(var(--crayon-teal))]',
  gold: 'bg-[rgb(var(--crayon-gold))]',
  red: 'bg-[rgb(var(--crayon-red))]',
}

export function TodoCards({ items, label, className }: { items: readonly TodoCard[]; label: string; className?: string }) {
  return (
    <ul aria-label={label} className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3', className)}>
      {items.map((item) => {
        const inner = (
          <>
            <i aria-hidden="true" className={cn('mt-1.5 block h-2.5 w-2.5 shrink-0 rounded-full', DOT[item.tone])} />
            <span className="min-w-0">
              <b className="block text-base font-semibold text-[rgb(var(--text-primary))]">{item.title}</b>
              <span className="block text-sm text-[rgb(var(--text-secondary))]">{item.body}</span>
              <em className="mt-1.5 block text-sm font-semibold not-italic text-[rgb(var(--crayon-violet-ink))]">{item.cta} →</em>
            </span>
          </>
        )
        const cls = cn(
          'flex h-full w-full items-start gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-left no-underline transition-shadow hover:shadow-md',
          focusRing,
        )
        return (
          <li key={item.id}>
            {item.href ? (
              <a className={cls} href={item.href} onClick={item.onClick ? (e) => { e.preventDefault(); item.onClick?.() } : undefined}>
                {inner}
              </a>
            ) : (
              <button type="button" className={cls} onClick={item.onClick}>
                {inner}
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
