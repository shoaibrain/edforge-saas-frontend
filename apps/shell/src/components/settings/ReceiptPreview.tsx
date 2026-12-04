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

function channels(color: string): [number, number, number] | null {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (c) => c + c) : hex[1]
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
  }
  const rgb = color.trim().match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i)
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/**
 * The brand colour as text on a white receipt: itself when it reads at 4.5:1,
 * else darkened until it does (#752 FIN-5). Unknown formats pass through.
 */
export function readableOnWhite(color: string): string {
  const c = channels(color)
  if (!c) return color
  let [r, g, b] = c
  for (let i = 0; i < 20 && 1.05 / (luminance([r, g, b]) + 0.05) < 4.5; i++) {
    r = Math.round(r * 0.9)
    g = Math.round(g * 0.9)
    b = Math.round(b * 0.9)
  }
  return `rgb(${r}, ${g}, ${b})`
}

/**
 * How a fee receipt reads with the settings on screen. Every value is a sample,
 * and the card says so: nothing here is a real receipt.
 */
export function ReceiptPreview({ name, tagline, details, logoUrl, accent, amount, date, className }: ReceiptPreviewProps) {
  const { t } = useTranslation('settings')
  // The school's own document colour is data: it reaches the classes below as one variable.
  const accentVar = { '--receipt-accent': accent || 'rgb(var(--tint))', ...(accent ? { '--receipt-accent-text': readableOnWhite(accent) } : {}) } as CSSProperties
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
          <b className={cn('block truncate text-base font-bold', accent && 'text-[var(--receipt-accent-text)]')}>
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
          <dd className={cn('m-0 text-right font-bold', accent && 'text-[var(--receipt-accent-text)]')}>
            {amount}
          </dd>
        </div>
      </dl>
    </figure>
  )
}
