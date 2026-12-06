/**
 * A save that didn't go through, shared by the desktop sheet and phone mark
 * entry: it stays named here until the next edit, save or discard, with the
 * reason when the server gave one we can name (the exam not open for marks,
 * or closed, or parts that don't add up). Every change to a saved mark can
 * be saved (A2, B10), so nothing is left "as saved".
 */
import { InlineAlert } from '@edforge/ui'
import type { ScoreErrorCode } from '../../../../lib/exams/score-errors'
import { useAcademicsI18n, usePhoneNumber } from '../../../../lib/i18n'

export function MarkSaveNotes({ saveFailed }: { saveFailed?: { saved: number; failed: number; refusal?: ScoreErrorCode | null } | null }) {
  const { t } = useAcademicsI18n()
  const n = usePhoneNumber()
  const failedNote = saveFailed ? (
    <InlineAlert variant="danger">
      {t('examModule.marks.savePartial', { saved: n(saveFailed.saved), failed: n(saveFailed.failed) })}
      {saveFailed.refusal ? ` ${t(`examModule.marks.refusal.${saveFailed.refusal}`)}` : ''}
    </InlineAlert>
  ) : null
  return failedNote
}
