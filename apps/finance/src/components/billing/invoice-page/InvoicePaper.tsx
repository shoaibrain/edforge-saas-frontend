/** The invoice as the family received it (design 2.0.6, finance/billing/invoice). */
import { cn } from '@edforge/ui'

interface InvoicePaperProps {
  label: string
  school: string
  stamp?: { word: string; tone: 'paid' | 'void' }
  numberLabel: string
  number: string
  issuedLabel: string
  issued: string
  issuedDay?: string
  billedForLabel: string
  billedFor: string
  billedForSub?: string
  lines: ReadonlyArray<{ id: string; label: string; amount: string }>
  totalLabel: string
  total: string
  due: string
  note: string
}

export function InvoicePaper(p: InvoicePaperProps) {
  return (
    <div aria-label={p.label} data-clarity-mask="true" className="sp-receipt shadow-raised">
      <div className="flex items-start justify-between gap-3">
        <h4 className="min-w-0">{p.school}</h4>
        {p.stamp && <span className={cn('sp-stamp', p.stamp.tone === 'void' ? 'sp-void' : 'sp-paid')}>{p.stamp.word}</span>}
      </div>
      <div className="mb-3 mt-4.5 flex justify-between gap-3">
        <div>
          <div className="sp-soft">{p.numberLabel}</div>
          <b>{p.number}</b>
        </div>
        <div className="text-right">
          <div className="sp-soft">{p.issuedLabel}</div>
          <b>{p.issued}</b>
          {p.issuedDay && <div className="sp-soft">{p.issuedDay}</div>}
        </div>
      </div>
      <div className="sp-soft">{p.billedForLabel}</div>
      <div className="mb-3">
        <b>{p.billedFor}</b>
        {p.billedForSub && <div>{p.billedForSub}</div>}
      </div>
      {p.lines.map((line) => (
        <div key={line.id} className="sp-line">
          <span>{line.label}</span>
          <span>{line.amount}</span>
        </div>
      ))}
      <div className="sp-line sp-total">
        <span>{p.totalLabel}</span>
        <span>{p.total}</span>
      </div>
      <div className="mt-2 sp-soft">{p.due}</div>
      <div className="mt-4.5 sp-soft text-xs leading-[1.6]">{p.note}</div>
    </div>
  )
}
