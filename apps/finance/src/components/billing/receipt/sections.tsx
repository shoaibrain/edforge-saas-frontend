/** The receipt page's headed groups: rows that open something, and the red jobs under "Something wrong?". */
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@edforge/ui'

const FOCUS = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-tint!'
const ROW = cn(
  'flex min-h-14 w-full items-center gap-3 border-0 border-t border-solid border-separator bg-transparent px-4 py-2 text-left font-sans text-inherit no-underline first:border-t-0',
  'transition-colors duration-150 hover:bg-background-tertiary/50 active:bg-background-tertiary',
  FOCUS,
)

export function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section aria-label={heading}>
      <h2 className="mb-2 mt-5.5 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5 text-text-primary">{heading}</h2>
      <div className="overflow-hidden rounded-xl bg-background-secondary">{children}</div>
    </section>
  )
}

export function Row({ lead, title, sub, value, href, onPress }: { lead?: ReactNode; title: string; sub?: string; value?: string; href: string; onPress: () => void }) {
  return (
    <a
      href={href}
      className={ROW}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        onPress()
      }}
    >
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium leading-5.5 text-text-primary">{title}</span>
        {sub && <span className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</span>}
      </span>
      {value ? <span className="text-sm tabular-nums text-text-secondary">{value}</span> : <ChevronRight aria-hidden="true" className="h-4 w-4 flex-none text-text-tertiary" />}
    </a>
  )
}

/** A job that undoes money: red words with a line saying what it does, never a button (design: receipt). */
export function DangerRow({ title, sub, onPress }: { title: string; sub: string; onPress: () => void }) {
  return (
    <button type="button" className={ROW} onClick={onPress}>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-medium leading-5.5 text-state-danger-fg">{title}</span>
        <span className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</span>
      </span>
    </button>
  )
}
