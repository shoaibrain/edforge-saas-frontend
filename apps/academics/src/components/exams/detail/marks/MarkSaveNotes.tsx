/**
 * What a save will leave as it is, shared by the desktop sheet and phone mark
 * entry. A saved Not taking (EXM-3) can be replaced by a mark but not
 * emptied, and a saved mark can't be cleared or have its Theory/Practical
 * parts changed here: all three wait on B10. Before Not taking is first
 * saved, the sheet says it can only be replaced by a mark afterwards. A save
 * that didn't go through stays named here until the next edit, save or
 * discard.
 */
import { InlineAlert } from '@edforge/ui'
import { newNotTakingCount, type MarkSheetDiff } from '../../../../lib/exams/marks'
import { useAcademicsI18n, usePhoneNumber } from '../../../../lib/i18n'

export function MarkSaveNotes({ diff, saveFailed }: { diff: MarkSheetDiff | null; saveFailed?: { saved: number; failed: number } | null }) {
  const { t } = useAcademicsI18n()
  const n = usePhoneNumber()
  const failedNote = saveFailed ? <InlineAlert variant="danger">{t('examModule.marks.savePartial', { saved: n(saveFailed.saved), failed: n(saveFailed.failed) })}</InlineAlert> : null
  if (!diff) return failedNote
  const clears = diff.blocked.filter((b) => b.reason === 'notTakingClear').length
  const others = diff.blocked.length - clears
  const fresh = newNotTakingCount(diff)
  return (
    <>
      {failedNote}
      {clears > 0 && <InlineAlert variant="warning">{t('examModule.marks.notTakingClear', { count: clears, value: n(clears) })}</InlineAlert>}
      {others > 0 && <InlineAlert variant="warning">{t('examModule.marks.blockedEdits', { count: others, value: n(others) })}</InlineAlert>}
      {fresh > 0 && <InlineAlert variant="info">{t('examModule.marks.notTakingNote', { count: fresh })}</InlineAlert>}
    </>
  )
}
