/** The receipt page's headed groups: rows that open something, and the red jobs under "Something wrong?". */
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

export function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section aria-label={heading}>
      <h2 className="rcp-gh">{heading}</h2>
      <div className="ef-group">{children}</div>
    </section>
  )
}

export function Row({ lead, title, sub, value, href, onPress }: { lead?: ReactNode; title: string; sub?: string; value?: string; href: string; onPress: () => void }) {
  return (
    <a
      href={href}
      className="rcp-row"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        onPress()
      }}
    >
      {lead}
      <span className="rcp-row-main">
        <div className="rcp-row-title">{title}</div>
        {sub && <div className="rcp-sub">{sub}</div>}
      </span>
      {value ? <span className="rcp-row-val">{value}</span> : <ChevronRight aria-hidden="true" size={18} strokeWidth={1.75} className="flex-none text-text-tertiary" />}
    </a>
  )
}

/** A job that undoes money: red words with a line saying what it does, never a button (design: receipt). */
export function DangerRow({ title, sub, onPress, disabled }: { title: string; sub: string; onPress: () => void; disabled?: boolean }) {
  return (
    <button type="button" data-danger="" className="rcp-row" disabled={disabled} onClick={onPress}>
      <span className="rcp-row-main">
        <div className="rcp-row-title">{title}</div>
        <div className="rcp-sub">{sub}</div>
      </span>
    </button>
  )
}

/** A line that states something and opens nothing. */
export function Fact({ title, sub, value }: { title: string; sub?: string; value: string }) {
  return (
    <div className="rcp-row">
      <span className="rcp-row-main">
        <div className="rcp-row-title">{title}</div>
        {sub && <div className="rcp-sub">{sub}</div>}
      </span>
      <span className="rcp-row-val">{value}</span>
    </div>
  )
}
