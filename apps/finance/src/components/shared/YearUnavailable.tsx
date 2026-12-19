import { InlineAlert } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { isRefusal } from '@edforge/api-client/errors'

/**
 * The school's academic years could not be read. A refusal (the role may not
 * read the school calendar) is said as such, never as "no year set up yet".
 */
export function YearUnavailable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation('payments')
  if (isRefusal(error)) return <InlineAlert variant="info">{t('yearAccess.refused')}</InlineAlert>
  return (
    <InlineAlert variant="danger">
      <span className="flex flex-wrap items-center gap-3">
        {t('yearAccess.failed')}
        <button type="button" className="inline-flex min-h-6 items-center font-semibold underline" onClick={onRetry}>{t('yearAccess.retry')}</button>
      </span>
    </InlineAlert>
  )
}
