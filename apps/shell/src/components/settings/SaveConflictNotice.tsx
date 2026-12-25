/**
 * Shown inside an editor when someone else saved the same values after it was
 * opened. What the person typed stays in the fields; they choose which to keep.
 */
import { useTranslation } from '@edforge/i18n'
import { Button, InlineAlert } from '@edforge/ui'

export interface ConflictRow {
  label: string
  /** As saved now. */
  theirs: string
  /** As typed here. */
  mine: string
}

export function SaveConflictNotice({ rows, busy, onKeepMine, onUseSaved }: { rows: readonly ConflictRow[]; busy?: boolean; onKeepMine: () => void; onUseSaved: () => void }) {
  const { t } = useTranslation('settings')
  return (
    <InlineAlert variant="warning">
      <div className="flex flex-col gap-2">
        <b className="font-semibold">{t('saveConflict.title')}</b>
        <dl className="m-0 flex flex-col gap-2">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="font-semibold">{row.label}</dt>
              <dd className="m-0">{t('saveConflict.saved', { value: row.theirs || t('saveConflict.empty') })}</dd>
              <dd className="m-0">{t('saveConflict.yours', { value: row.mine || t('saveConflict.empty') })}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onUseSaved} disabled={busy}>
            {t('saveConflict.useSaved')}
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={onKeepMine} isLoading={busy}>
            {t('saveConflict.keepMine')}
          </Button>
        </div>
      </div>
    </InlineAlert>
  )
}
