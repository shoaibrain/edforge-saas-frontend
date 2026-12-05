/**
 * Periods and bells on a phone (PD-02), read only: school hours from the sets,
 * then one grouped list per set with its periods and breaks in clock order,
 * the possible overlaps, and the old planner while it holds the writes.
 */
import { GroupedList, InlineAlert, ListRow, MobilePageFrame } from '@edforge/ui'
import { usePeriodText, usePeriodsBack, type PeriodsProps } from './view'
import { SetTag } from './parts'
import { Overlaps } from './Overlaps'

export function PhonePeriods({ sets, hours, overlaps, openOldPlanner, partial }: PeriodsProps) {
  const text = usePeriodText()
  const { t, n } = text
  const back = usePeriodsBack()
  const lead = [hours ? t('periods.hoursShort', { range: text.range(hours.start, hours.end) }) : '', t('periods.setCount', { count: sets.length, n: n(sets.length) })]
    .filter(Boolean)
    .join(' · ')

  return (
    <MobilePageFrame chrome="pushed" title={t('periods.title')} subtitle={lead} back={back}>
      {partial && <InlineAlert variant="warning">{t('periods.partFailed')}</InlineAlert>}
      {sets.map((set) => (
        <div key={set.key} className="flex flex-col gap-1.5">
          <div className="flex flex-col gap-1 px-4">
            <h2 className="m-0 text-base font-semibold">
              <SetTag set={set} />
            </h2>
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{text.summary(set)}</p>
          </div>
          <GroupedList aria-label={text.setName(set)}>
            {set.rows.map((row) => (
              <ListRow
                key={row.id}
                title={row.kind === 'class' ? text.rowName(set, row) : <span className="text-[rgb(var(--text-secondary))]">{text.rowName(set, row)}</span>}
                subtitle={text.range(row.start, row.end)}
                value={<span className="tabular-nums">{text.minutes(row.minutes)}</span>}
              />
            ))}
          </GroupedList>
        </div>
      ))}

      <Overlaps overlaps={overlaps} />

      {openOldPlanner && (
        <GroupedList aria-label={t('periods.oldPlanner')}>
          <ListRow title={t('periods.oldPlanner')} subtitle={t('periods.oldPlannerFoot')} onPress={openOldPlanner} />
        </GroupedList>
      )}
    </MobilePageFrame>
  )
}
