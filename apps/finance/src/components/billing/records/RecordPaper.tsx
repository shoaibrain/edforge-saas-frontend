/**
 * A finance record drawn as the family received it (rule "Paper preview"):
 * the school and its PAN, the document's code and both dates, who it is for,
 * its lines and total, and a stamp when something happened to it.
 *
 * The paper ground and warm paper ink belong to SK-2's paper tokens; until
 * they land it stands on the page's primary ground and ink.
 */
import type { ReactNode } from 'react'
import { cn } from '@edforge/ui'

export interface PaperLine {
  key: string
  label: ReactNode
  amount: string
  muted?: boolean
}

export interface RecordPaperProps {
  label: string
  school: string
  place?: string
  stamp?: { label: string; tone: 'success' | 'danger' | 'neutral' }
  docLabel: string
  code: string
  dateLabel: string
  date: string
  dateSub?: string
  partyLabel: string
  party: ReactNode
  lines: readonly PaperLine[]
  totalLabel: string
  total: string
  children?: ReactNode
  className?: string
}

const STAMP = {
  success: 'text-[rgb(var(--state-success-fg))]',
  danger: 'text-[rgb(var(--state-danger-fg))]',
  neutral: 'text-[rgb(var(--text-secondary))]',
} as const

export function RecordPaper({ label, school, place, stamp, docLabel, code, dateLabel, date, dateSub, partyLabel, party, lines, totalLabel, total, children, className }: RecordPaperProps) {
  return (
    <section
      aria-label={label}
      data-clarity-mask="true"
      className={cn(
        'rounded-lg bg-[rgb(var(--background-primary))] px-7 pb-6 pt-7 text-phone-footnote leading-5 text-[rgb(var(--text-primary))] shadow-[var(--shadow-raised)]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="m-0 text-base font-semibold leading-6">{school}</h4>
          {place && <p className="m-0 text-[rgb(var(--text-secondary))]">{place}</p>}
        </div>
        {stamp && (
          <span className={cn('inline-block rounded-md border-[1.5px] border-current px-2 py-px text-xs font-bold', STAMP[stamp.tone])}>{stamp.label}</span>
        )}
      </div>
      <div className="mb-3 mt-4 flex justify-between gap-3">
        <div>
          <p className="m-0 text-[rgb(var(--text-secondary))]">{docLabel}</p>
          <b className="tabular-nums">{code}</b>
        </div>
        <div className="text-right">
          <p className="m-0 text-[rgb(var(--text-secondary))]">{dateLabel}</p>
          <b>{date}</b>
          {dateSub && <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">{dateSub}</p>}
        </div>
      </div>
      <p className="m-0 text-[rgb(var(--text-secondary))]">{partyLabel}</p>
      <div className="mb-3">{party}</div>
      <ul className="m-0 list-none p-0">
        {lines.map((l) => (
          <li key={l.key} className="flex justify-between gap-3 border-b border-[rgb(var(--separator))] py-2 tabular-nums">
            <span className={cn(l.muted && 'text-[rgb(var(--text-secondary))]')}>{l.label}</span>
            <span>{l.amount}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-between gap-3 pt-3 text-base font-bold tabular-nums">
        <span>{totalLabel}</span>
        <span>{total}</span>
      </div>
      {children}
    </section>
  )
}
