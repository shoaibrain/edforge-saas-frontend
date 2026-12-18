import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'

export interface SchoolPaperPreviewProps {
  /** Defaults to "What this creates". */
  title?: string
  /** The real paper, filled from the form's fields as they are typed (SP-6). */
  children: ReactNode
  /** One sentence under the paper, in the app's voice. */
  note?: string
  className?: string
}

/** The companion beside a form that shows the paper the form will make, at true proportions (SP-6). */
export function SchoolPaperPreview({ title, children, note, className }: SchoolPaperPreviewProps) {
  const { t } = useTranslation('common')
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('flex min-w-0 max-w-full flex-col gap-3', className)}>
      <h2 id={id} className="m-0 text-phone-footnote font-semibold text-text-secondary">
        {title ?? t('schoolPaper.whatThisCreates')}
      </h2>
      {children}
      {note ? <p className="m-0 text-sm text-text-secondary">{note}</p> : null}
    </section>
  )
}
