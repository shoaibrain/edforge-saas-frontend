import type { CSSProperties } from 'react'
import { useTranslation } from '@edforge/i18n'
import { StatusBadge } from '@edforge/ui'
import { cn } from '@/lib/utils'

export interface ReceiptPreviewProps {
  /** The name printed at the top. */
  name: string
  tagline?: string
  /** One line: address, phone or tax number. */
  details?: string
  logoUrl?: string
  /** The school's document colour, from its branding. Falls back to teal. */
  accent?: string
  /** The sample amount, already formatted with the workspace currency and grouping. */
  amount: string
  /** The sample date, already in the workspace calendar. */
  date?: string
  className?: string
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

/**
 * How a fee receipt reads with the settings on screen. Every value is a sample,
 * and the card says so: nothing here is a real receipt.
 */
export function ReceiptPreview({ name, tagline, details, logoUrl, accent, amount, date, className }: ReceiptPreviewProps) {
  const { t } = useTranslation('settings')
  // The school's own document colour is data: it reaches the classes below as one variable.
  const accentVar = { '--receipt-accent': accent || 'rgb(var(--crayon-teal))' } as CSSProperties
  return (
    <figure
      aria-label={t('parts.receipt.label')}
      style={accentVar}
      className={cn(
        'm-0 flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] p-3.5 text-[rgb(var(--text-primary))]',
        className,
      )}
    >
      <div className="flex items-center justify-between">
        <StatusBadge tone="neutral">{t('parts.receipt.sample')}</StatusBadge>
        {date && <span className="text-xs text-[rgb(var(--text-tertiary))]">{date}</span>}
      </div>
      <div className="flex items-center gap-3">
        {logoUrl ? (
          <img src={logoUrl} alt="" className="h-11 w-11 flex-none rounded-lg object-contain" />
        ) : (
          <span
            aria-hidden="true"
            className="grid h-11 w-11 flex-none place-items-center rounded-lg bg-[var(--receipt-accent)] text-sm font-bold text-[rgb(var(--action-primary-fg))]"
          >
            {initialsOf(name)}
          </span>
        )}
        <span className="min-w-0">
          <b className={cn('block truncate text-base font-bold', accent && 'text-[var(--receipt-accent)]')}>
            {name}
          </b>
          {tagline && <span className="block text-xs text-[rgb(var(--text-secondary))]">{tagline}</span>}
          {details && <span className="block text-xs text-[rgb(var(--text-secondary))]">{details}</span>}
        </span>
      </div>
      <div className="h-0.75 rounded-sm bg-[var(--receipt-accent)]" aria-hidden="true" />
      <dl className="m-0 flex flex-col gap-2 text-sm">
        {[
          [t('parts.receipt.number'), t('parts.receipt.sampleNumber')],
          [t('parts.receipt.student'), t('parts.receipt.sampleStudent')],
          [t('parts.receipt.item'), amount],
        ].map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-[rgb(var(--text-secondary))]">{label}</dt>
            <dd className="m-0 text-right">{value}</dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[rgb(var(--text-secondary))]">{t('parts.receipt.paid')}</dt>
          <dd className={cn('m-0 text-right font-bold', accent && 'text-[var(--receipt-accent)]')}>
            {amount}
          </dd>
        </div>
      </dl>
    </figure>
  )
}
