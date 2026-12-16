/**
 * School day on phones (canvas PhoneDay): the day's shifts as bars on one
 * line of hours, the shifts, then the special days. "Add shift" is the
 * dock's action.
 */
import { useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { GroupedList, InlineAlert, ListRow, MobilePageFrame, StatusBadge, cn, focusRing, toMinutes, type MobilePageBack } from '@edforge/ui'
import type { BellScheduleResponseDto } from '@edforge/types/scheduling'
import { span, type DayColumn } from './day'
import type { DayViewProps } from './DeskDay'
import { DayNotice } from './DeskDay'
import { DAY_ROUTE, PinnedBell, columnName, dayTypeName, pinnedBell, shiftGrades, specialLine, useDayText } from './parts'
import { SchoolHoursRow } from './SchoolHours'
import { RoutinesCard } from './RoutinesCard'
import { useAcadFlag } from '@edforge/abac'

const BAR: Record<DayColumn['tone'], string> = {
  morning: 'bg-[rgb(var(--crayon-gold-soft))]',
  day: 'bg-[rgb(var(--crayon-blue-soft))]',
  academics: 'bg-[rgb(var(--area-academics-soft))]',
}
const MARK: Record<DayColumn['tone'], string> = {
  morning: 'bg-[rgb(var(--crayon-gold))]',
  day: 'bg-[rgb(var(--crayon-blue))]',
  academics: 'bg-[rgb(var(--area-academics))]',
}

function Overview({ columns }: { columns: DayColumn[] }) {
  const { k, time } = useDayText()
  const whole = span(columns)
  if (!whole) return null
  const from = toMinutes(whole.start)
  const length = Math.max(toMinutes(whole.end) - from, 1)
  const at = (t: string) => ((toMinutes(t) - from) / length) * 100
  // A phone has room for a label about every 15% of the width; closer starts would print over each other.
  const starts = [...new Set(columns.map((c) => c.start))].sort((a, b) => toMinutes(a) - toMinutes(b))
  const inner = starts.reduce<string[]>((kept, t) => (at(t) - at(kept.at(-1) ?? whole.start) >= 15 && at(whole.end) - at(t) >= 15 ? [...kept, t] : kept), [])
  const ticks = [whole.start, ...inner.filter((t) => t !== whole.start), whole.end]
  return (
    <div className="rounded-[14px] bg-[rgb(var(--background-secondary))] px-4 pb-3 pt-3.5">
      <div className="relative" style={{ height: columns.length * 24 - 6 }} aria-hidden="true">
        {columns.map((c, i) => (
          <div
            key={c.id}
            className={cn('absolute h-4.5 rounded-[5px]', BAR[c.tone])}
            style={{ top: i * 24, left: `${at(c.start)}%`, width: `${at(c.end) - at(c.start)}%` }}
          />
        ))}
      </div>
      <ul aria-label={k('title')} className="sr-only">
        {columns.map((c) => (
          <li key={c.id}>{`${columnName(c, k)}: ${time(c.start)} – ${time(c.end)}`}</li>
        ))}
      </ul>
      <div aria-hidden="true" className="relative mt-1 h-4 text-xs tabular-nums text-[rgb(var(--text-tertiary))]">
        {ticks.map((t, i) => (
          <span
            key={t}
            className={cn('absolute', i === 0 ? 'left-0' : i === ticks.length - 1 ? 'right-0' : '-translate-x-1/2')}
            style={i === 0 || i === ticks.length - 1 ? undefined : { left: `${at(t)}%` }}
          >
            {time(t)}
          </span>
        ))}
      </div>
    </div>
  )
}

export function PhoneDay({ data, state, caption, columns, canCreate, canEdit, canDelete = false, schoolId, canEditCalendar, onAdd, onUseOnDates, back }: DayViewProps & { back: MobilePageBack }) {
  const text = useDayText()
  const { k, n, hours } = text
  const routinesOn = useAcadFlag('acadDayRoutines')
  const navigate = useNavigate()
  const open = (shift: string) => void navigate({ to: DAY_ROUTE, search: { shift } } as never)
  const href = (shift: string) => `${DAY_ROUTE}?shift=${encodeURIComponent(shift)}`
  const fallback = data.cards.find((c) => c.isDefault)
  const empty = data.bells.length === 0 && data.columns.length === 0
  const toneOf = new Map(columns.map((c) => [c.id, c.tone]))
  const pinned = pinnedBell(data.profile)
  return (
    <MobilePageFrame
      chrome="pushed"
      title={k('title')}
      titleDisplay="hidden"
      subtitle={caption || undefined}
      back={back}
      state={state}
      onRetry={data.retry}
      errorTitle={k('loadFailed')}
      primaryAction={canCreate ? { label: k('addShift'), icon: Plus, onPress: onAdd } : undefined}
    >
      {empty ? (
        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
          <h2 className="m-0 text-phone-headline font-semibold text-[rgb(var(--text-primary))]">{k('empty.title')}</h2>
          <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('empty.body')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {!canEdit && <InlineAlert variant="info">{k('readOnly')}</InlineAlert>}
          <DayNotice data={data} show={data.columns.length === 0} />
          {pinned !== null && (
            <div className="flex justify-end">
              <PinnedBell name={pinned} />
            </div>
          )}
          <Overview columns={columns} />
          <GroupedList header={k('shifts')} footer={fallback ? k('shiftsFooter', { name: fallback.bell.bellScheduleName }) : undefined}>
            {data.cards.map((card) => {
              const periods = card.bell.instructionalPeriodCount ?? card.bell.periodCount
              const grades = shiftGrades(card, data.cards, data.enabled, data.nameOf, k)
              const tone = toneOf.get(card.bell.bellScheduleId) ?? card.tone
              return (
                <ListRow
                  key={card.bell.bellScheduleId}
                  leading={<span aria-hidden="true" className={cn('block h-7 w-2.5 rounded-[3px]', MARK[tone])} />}
                  title={card.bell.bellScheduleName}
                  subtitle={[
                    card.startsOn ? k('startsOn', { date: text.date(card.startsOn) }) : '',
                    hours(card.start, card.end),
                    periods ? k('periods', { count: periods, n: n(periods) }) : '',
                    grades,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  badge={card.isDefault ? <StatusBadge tone="neutral" size="sm">{k('default')}</StatusBadge> : undefined}
                  href={canEdit ? href(card.bell.bellScheduleId) : undefined}
                  onPress={canEdit ? () => open(card.bell.bellScheduleId) : undefined}
                  accessory={canEdit ? 'chevron' : 'none'}
                />
              )
            })}
            {canCreate && <ListRow icon={Plus} title={k('addShift')} onPress={onAdd} accessory="none" />}
          </GroupedList>
          {(data.special.length > 0 || canCreate) && (
            <GroupedList header={k('special')} footer={k('specialFooter')}>
              {data.special.map((bell) =>
                canEditCalendar ? (
                  <SpecialRow key={bell.bellScheduleId} bell={bell} canEdit={canEdit} onOpen={() => open(bell.bellScheduleId)} onUseOnDates={() => onUseOnDates(bell.bellScheduleId)} />
                ) : (
                  <ListRow
                    key={bell.bellScheduleId}
                    title={dayTypeName(bell, k)}
                    subtitle={specialLine(bell, text)}
                    href={canEdit ? href(bell.bellScheduleId) : undefined}
                    onPress={canEdit ? () => open(bell.bellScheduleId) : undefined}
                    accessory={canEdit ? 'chevron' : 'none'}
                  />
                ),
              )}
              {canCreate && <ListRow icon={Plus} title={k('addSpecial')} onPress={onAdd} accessory="none" />}
            </GroupedList>
          )}
          <SchoolHoursRow canEdit={canEdit} />
          {routinesOn && schoolId && <RoutinesCard schoolId={schoolId} canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} today={data.today} />}
        </div>
      )}
    </MobilePageFrame>
  )
}

/** A special day with its own "Use on dates…" beside it: the name opens the shift, the button the dates sheet. */
function SpecialRow({ bell, canEdit, onOpen, onUseOnDates }: { bell: BellScheduleResponseDto; canEdit: boolean; onOpen: () => void; onUseOnDates: () => void }) {
  const text = useDayText()
  const { k } = text
  const name = dayTypeName(bell, k)
  const body = (
    <>
      <span className="block text-base leading-snug text-[rgb(var(--text-primary))]">{name}</span>
      <span className="block text-sm text-[rgb(var(--text-secondary))]">{specialLine(bell, text)}</span>
    </>
  )
  return (
    <li className="flex min-h-14 items-center gap-2 border-t border-[rgb(var(--separator))] ps-4 pe-2 first:border-t-0">
      {canEdit ? (
        <button type="button" onClick={onOpen} className={cn('min-h-11 min-w-0 flex-1 py-2 text-start', focusRing)}>
          {body}
        </button>
      ) : (
        <span className="min-w-0 flex-1 py-2">{body}</span>
      )}
      <button
        type="button"
        onClick={onUseOnDates}
        aria-label={k('useOnDatesLabel', { name })}
        className={cn('inline-flex min-h-11 flex-none items-center rounded-lg px-2 text-phone-subhead font-medium text-[rgb(var(--tint))]', focusRing)}
      >
        {k('useOnDates')}
      </button>
    </li>
  )
}
