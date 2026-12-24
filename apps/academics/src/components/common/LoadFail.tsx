import { CircleAlert, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@edforge/ui'

/**
 * A read that failed, as Academics draws it (rt.js errorBlock): one card at the column's start that
 * names what didn't load, says nothing entered is lost, and one gray Try again.
 */
export function LoadFail({ title, onRetry }: { title: string; onRetry: () => void }) {
  const { t } = useTranslation('common')
  return (
    <div role="alert" className="flex max-w-160 items-start gap-3.5 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-5 shadow-raised">
      {/* guardrail-allow style/icon-in-tile-head: the approved error card (academics rt.js errorBlock) leads with its danger tile. */}
      <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-[var(--radius-sm)] bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]">
        <CircleAlert className="h-4.5 w-4.5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h2 className="m-0 text-phone-body leading-5.5 font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t('states.error.body')}</p>
        <div className="mt-1 flex gap-2">
          <Button variant="gray" onClick={onRetry}>
            <RefreshCw aria-hidden="true" />
            {t('states.tryAgain')}
          </Button>
        </div>
      </div>
    </div>
  )
}
