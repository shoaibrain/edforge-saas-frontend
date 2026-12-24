/**
 * The receipt as the family received it (design 2.0.2, finance/payments/receipt).
 * Paper is white in both themes, so it carries its own ink (school-paper.css).
 */
import type { ReactNode } from 'react'
import { cn } from '@edforge/ui'

interface ReceiptPaperProps {
  label: string
  school: string
  schoolLine?: string
  stamp: { word: string; tone: 'paid' | 'refunded' | 'void' }
  numberLabel: string
  number: string
  dateLabel: string
  date: string
  time?: string
  fromLabel: string
  from: ReactNode
  lines: ReadonlyArray<{ label: string; amount: string }>
  totalLabel: string
  total: string
  words: string
  receivedBy?: string
  balance?: string
}

const STAMP = { paid: 'sp-paid', refunded: 'sp-refunded', void: 'sp-void' } as const

export function ReceiptPaper(p: ReceiptPaperProps) {
  return (
    <div
      aria-label={p.label}
      data-clarity-mask="true"
      className="sp-receipt rounded-md px-7 pb-6 pt-7 text-phone-footnote shadow-raised"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 text-base font-semibold leading-5.5">{p.school}</h3>
          {p.schoolLine && <div className="sp-soft">{p.schoolLine}</div>}
        </div>
        <span className={cn('inline-block rounded-md border-[1.5px] border-solid border-current px-2 py-px text-xs font-bold', STAMP[p.stamp.tone])}>{p.stamp.word}</span>
      </div>
      <div className="mb-3 mt-4.5 flex justify-between gap-3">
        <div>
          <div className="sp-soft">{p.numberLabel}</div>
          <b>{p.number}</b>
        </div>
        <div className="text-right">
          <div className="sp-soft">{p.dateLabel}</div>
          <b>{p.date}</b>
          {p.time && <div className="text-xs sp-soft">{p.time}</div>}
        </div>
      </div>
      <div className="sp-soft">{p.fromLabel}</div>
      <div className="mb-3">{p.from}</div>
      {p.lines.map((line) => (
        <div key={line.label} className="flex justify-between gap-3 sp-rule py-1.75 tabular-nums">
          <span>{line.label}</span>
          <span>{line.amount}</span>
        </div>
      ))}
      <div className="flex justify-between gap-3 pt-3 text-base font-bold tabular-nums">
        <span>{p.totalLabel}</span>
        <span>{p.total}</span>
      </div>
      <div className="mt-1.5 sp-soft">{p.words}</div>
      {(p.receivedBy || p.balance) && (
        <div className="mt-6.5 flex justify-between gap-3 sp-soft">
          <span>{p.receivedBy}</span>
          <span>{p.balance}</span>
        </div>
      )}
    </div>
  )
}
