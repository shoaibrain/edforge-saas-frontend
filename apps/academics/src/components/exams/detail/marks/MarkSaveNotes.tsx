/**
 * What a save will leave as it is, shared by the desktop sheet and phone mark
 * entry. A saved mark can't have its Theory/Practical parts changed here yet
 * (B10). A save that didn't go through stays named here until the next edit,
 * save or discard, with the reason when the server gave one we can name
 * (the exam not open for marks, or closed). Emptying a saved mark or Not
 * taking clears it on save (A2).
 */
import { InlineAlert } from '@edforge/ui'
import type { MarkSheetDiff } from '../../../../lib/exams/marks'
import type { ScoreErrorCode } from '../../../../lib/exams/score-errors'
import { useAcademicsI18n, usePhoneNumber } from '../../../../lib/i18n'

export function MarkSaveNotes({ diff, saveFailed }: { diff: MarkSheetDiff | null; saveFailed?: { saved: number; failed: number; refusal?: ScoreErrorCode | null } | null }) {
  const { t } = useAcademicsI18n()
  const n = usePhoneNumber()
  const failedNote = saveFailed ? (
    <InlineAlert variant="danger">
      {t('examModule.marks.savePartial', { saved: n(saveFailed.saved), failed: n(saveFailed.failed) })}
      {saveFailed.refusal ? ` ${t(`examModule.marks.refusal.${saveFailed.refusal}`)}` : ''}
    </InlineAlert>
  ) : null
  if (!diff) return failedNote
  const others = diff.blocked.length
  return (
    <>
      {failedNote}
      {others > 0 && <InlineAlert variant="warning">{t('examModule.marks.blockedEdits', { count: others, value: n(others) })}</InlineAlert>}
    </>
  )
}
