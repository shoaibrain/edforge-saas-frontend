/** The shared conflict sheet with the settings pages' words. */
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime } from '@edforge/date-utils'
import { SaveConflictSheet as Sheet, type ConflictRow } from '@edforge/ui'

export function SaveConflictSheet({
  rows,
  savedAt,
  ...actions
}: {
  rows: readonly ConflictRow[]
  savedAt?: string
  busy?: boolean
  onSaveMine: () => void
  onUseLatest: () => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('common')
  const time = formatSchoolTime(savedAt, { language: i18n.language })
  return (
    <Sheet
      {...actions}
      rows={rows}
      text={{
        title: t('saveConflict.title'),
        savedAt: time ? t('saveConflict.savedAt', { time }) : undefined,
        body: t('saveConflict.body'),
        latest: t('saveConflict.latest'),
        yours: t('saveConflict.yours'),
        foot: t('saveConflict.foot'),
        saveMine: t('saveConflict.saveMine'),
        useLatest: t('saveConflict.useLatest'),
        empty: t('saveConflict.empty'),
      }}
    />
  )
}
