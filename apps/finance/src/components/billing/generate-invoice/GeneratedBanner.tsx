/**
 * Shown when an invoice was opened straight after Generate invoices: says
 * whether it was issued or kept as a draft.
 */

import { Link } from '@tanstack/react-router'
import { CheckCircle2, FileText, Plus, X } from 'lucide-react'
import { cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'

interface GeneratedBannerProps {
  generated: 'issued' | 'draft'
  onDismiss: () => void
}

export function GeneratedBanner({ generated, onDismiss }: GeneratedBannerProps) {
  const { t } = useTranslation('payments')
  const issued = generated === 'issued'
  return (
    <div
      role="status"
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 print:hidden',
        issued
          ? 'border-[rgb(var(--state-success-border)/0.4)] bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]'
          : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))]',
      )}
    >
      {issued ? <CheckCircle2 className="h-5 w-5 flex-none" /> : <FileText className="h-5 w-5 flex-none" />}
      <p className="min-w-60 flex-1 text-sm">
        <span className="font-semibold">{t(issued ? 'generateInvoices.banner.issued' : 'generateInvoices.banner.draft')}</span>
        {/* A draft's own state banner already says what issuing does. */}
        {issued && <> {t('generateInvoices.banner.issuedBody')}</>}
      </p>
      <Link
        to="/invoices/generate"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 text-sm font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]"
      >
        <Plus className="h-3.5 w-3.5" />
        {t('generateInvoices.banner.another')}
      </Link>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('generateInvoices.banner.dismiss')}
        className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[rgb(var(--background-tertiary))]"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
