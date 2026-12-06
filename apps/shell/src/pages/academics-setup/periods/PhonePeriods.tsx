/**
 * Periods and bells on a phone (PD-02, P-8 board 7): school hours from the
 * sets, then one grouped list per set with its periods and breaks in clock
 * order (a bell set's heading opens it to edit, its Add adds a period, a row
 * opens that period), Add bell set, the possible overlaps, and the old
 * planner. The dock's pill adds a period to the chosen set.
 */
import { Plus } from 'lucide-react'
import { GroupedList, InlineAlert, ListRow, MobilePageFrame } from '@edforge/ui'
import { usePeriodText, usePeriodsBack, type PeriodsProps } from './view'
import { SetTag } from './parts'
import { Overlaps } from './Overlaps'

export function PhonePeriods({ sets, hours, overlaps, selected, openOldPlanner, partial, openBellSet, openPeriod }: PeriodsProps) {
  const text = usePeriodText()
  const { t, n } = text
  const back = usePeriodsBack()
  const lead = [hours ? t('periods.hoursShort', { range: text.range(hours.start, hours.end) }) : '', t('periods.setCount', { count: sets.length, n: n(sets.length) })]
    .filter(Boolean)
    .join(' · ')

  return (
    <MobilePageFrame
      chrome="pushed"
      title={t('periods.title')}
      subtitle={lead}
      back={back}
      primaryAction={selected ? { label: t('periods.addPeriod'), icon: Plus, onPress: () => openPeriod(selected.key, null) } : undefined}
    >
      {partial && <InlineAlert variant="warning">{t('periods.partFailed')}</InlineAlert>}
      {sets.map((set) => (
        <div key={set.key} className="flex flex-col gap-1.5">
          <div className="flex items-start gap-2 px-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="m-0 text-base font-semibold">
                <SetTag set={set} />
              </h2>
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{text.summary(set)}</p>
            </div>
            {set.source === 'bell' && (
              <button
                type="button"
                onClick={() => openBellSet(set.key)}
                aria-label={t('periods.editNamed', { set: text.setName(set) })}
                className="min-h-11 min-w-11 px-2 text-phone-subhead text-[rgb(var(--tint))]"
              >
                {t('periods.edit')}
              </button>
            )}
            <button
              type="button"
              onClick={() => openPeriod(set.key, null)}
              aria-label={t('periods.addTo', { set: text.setName(set) })}
              className="-me-2 min-h-11 min-w-11 px-2 text-phone-subhead font-semibold text-[rgb(var(--tint))]"
            >
              {t('periods.add')}
            </button>
          </div>
          <GroupedList aria-label={text.setName(set)}>
            {set.rows.map((row) => (
              <ListRow
                key={row.id}
                title={row.kind === 'class' ? text.rowName(set, row) : <span className="text-[rgb(var(--text-secondary))]">{text.rowName(set, row)}</span>}
                subtitle={text.range(row.start, row.end)}
                value={<span className="tabular-nums">{text.minutes(row.minutes)}</span>}
                onPress={() => openPeriod(set.key, row.id)}
              />
            ))}
          </GroupedList>
        </div>
      ))}

      <GroupedList aria-label={t('periods.addBellSet')}>
        <ListRow title={<span className="text-[rgb(var(--tint))]">{t('periods.addBellSet')}</span>} onPress={() => openBellSet(null)} />
      </GroupedList>

      <Overlaps overlaps={overlaps} />

      {openOldPlanner && (
        <GroupedList aria-label={t('periods.oldPlanner')}>
          <ListRow title={t('periods.oldPlanner')} subtitle={t('periods.oldPlannerFoot')} onPress={openOldPlanner} />
        </GroupedList>
      )}
    </MobilePageFrame>
  )
}
