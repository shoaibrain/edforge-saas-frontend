/**
 * Above the list while it shows invoices carrying the same fee for the same
 * term: how many, and the way to Review repeats, where each student's copies
 * are laid out and the unpaid ones can be cancelled.
 */
import { useId } from 'react'
import { Link } from '@tanstack/react-router'
import { Copy } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface RepeatsTrayProps {
  /** Invoices flagged as sharing a fee with another. */
  count: number
  /** The year on screen, carried to Review repeats. */
  yearId?: string
}

export function RepeatsTray({ count, yearId }: RepeatsTrayProps) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicesMonth.repeatsTray.${key}`, vals(o))
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="flex flex-wrap items-center gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] px-5 py-4">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]">
        <Copy className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id={titleId} className="text-sm font-semibold text-[rgb(var(--text-primary))]">{k('title', { count })}</h2>
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('body')}</p>
      </div>
      <Link
        to="/invoices/repeats"
        search={{ year: yearId }}
        className="inline-flex h-10 items-center rounded-xl border border-[rgb(var(--border-primary)/0.6)] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
      >
        {k('open')}
      </Link>
    </section>
  )
}
