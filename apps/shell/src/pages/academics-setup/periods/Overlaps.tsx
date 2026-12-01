/**
 * Possible overlaps between period sets (plan §10.1): worked out in the
 * browser from period times, so labelled "possible overlap" until BE-CAL-1
 * checks them on the server. Never blocks anything.
 */
import { GroupedList, ListRow } from '@edforge/ui'
import type { PossibleOverlap } from './sets'
import { usePeriodText } from './view'

export function Overlaps({ overlaps }: { overlaps: PossibleOverlap[] }) {
  const text = usePeriodText()
  const { t } = text
  if (!overlaps.length) return null
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-1 px-4">
        <h2 className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">
          {t('periods.overlaps.title')}
        </h2>
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('periods.overlaps.foot')}</p>
      </div>
      <GroupedList aria-label={t('periods.overlaps.title')}>
        {overlaps.map((o) => (
          <ListRow key={`${o.a.row.id}|${o.b.row.id}`} title={text.overlap(o)} subtitle={t('periods.overlaps.label')} />
        ))}
      </GroupedList>
    </div>
  )
}
