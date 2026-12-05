/**
 * What a save will leave as it is, shared by the desktop sheet and phone mark
 * entry. A saved Not taking (EXM-3) can be replaced by a mark but not
 * emptied, and a saved mark can't be cleared or have its Theory/Practical
 * parts changed here: all three wait on B10. Before Not taking is first
 * saved, the sheet says it can only be replaced by a mark afterwards.
 */
import { InlineAlert } from '@edforge/ui'
import { newNotTakingCount, type MarkSheetDiff } from '../../../../lib/exams/marks'
import { useAcademicsI18n } from '../../../../lib/i18n'

export function MarkSaveNotes({ diff }: { diff: MarkSheetDiff | null }) {
  const { t } = useAcademicsI18n()
  if (!diff) return null
  const clears = diff.blocked.filter((b) => b.reason === 'notTakingClear').length
  const others = diff.blocked.length - clears
  const fresh = newNotTakingCount(diff)
  return (
    <>
      {clears > 0 && <InlineAlert variant="warning">{t('examModule.marks.notTakingClear', { count: clears })}</InlineAlert>}
      {others > 0 && <InlineAlert variant="warning">{t('examModule.marks.blockedEdits', { count: others })}</InlineAlert>}
      {fresh > 0 && <InlineAlert variant="info">{t('examModule.marks.notTakingNote', { count: fresh })}</InlineAlert>}
    </>
  )
}
