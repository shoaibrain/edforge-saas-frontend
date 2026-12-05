/**
 * EXM-2: publishing with result cards that have no class teacher's remark or
 * conduct asks first ("12 result cards have no remark or conduct. Publish
 * anyway?"), because published cards can't change. Confirm resends the
 * publish with `acknowledgeIncompleteRemarks`.
 */
import { ConfirmSheet } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface IncompleteRemarksSheetProps {
  /** Cards missing a remark or conduct; null keeps the sheet closed. */
  count: number | null
  busy: boolean
  progress?: string
  error?: string
  onConfirm: () => void
  onCancel: () => void
  presentation?: 'sheet' | 'alert'
}

export function IncompleteRemarksSheet({ count, busy, progress, error, onConfirm, onCancel, presentation }: IncompleteRemarksSheetProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.confirm.incompleteRemarks.${key}`, o)
  const n = count ?? 0
  return (
    <ConfirmSheet
      open={count !== null}
      presentation={presentation}
      title={k('title', { count: n, value: formatNumber(n) })}
      body={k('body', { count: n })}
      confirmLabel={k('cta')}
      cancelLabel={k('cancel')}
      busy={busy}
      progress={progress}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
