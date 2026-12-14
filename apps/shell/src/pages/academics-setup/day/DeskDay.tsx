/**
 * School day on tablet and desktop (canvas DeskDay): the setup step bar, the
 * day's shifts side by side on one time axis with the now line and the
 * hand-over band, a Normal / Exam day / Half day preview, then beside it
 * what is on right now, the shift cards and the special days.
 */
import type { ReactNode } from 'react'
import { useAcadFlag } from '@edforge/abac'
import { CalendarOff, Plus, Users } from 'lucide-react'
import { Button, ErrorState, InlineAlert, PageHero, SegmentedControl, StatusBadge, cn } from '@edforge/ui'
import { SettingsSkeleton } from '@/components/settings/SettingsShared'
import { SetupSteps } from '@/components/scheduling/SetupSteps'
import type { SetupStepState } from '@/components/scheduling/setup-steps'
import { overlapOf, DAY_KINDS, type DayColumn, type DayKind } from './day'
import type { DayData } from './useDayData'
import { PinnedBell, RightNowCard, SPECIAL_TONE, ShiftCardLink, Timeline, dayTypeName, pinnedBell, specialLine, useDayText } from './parts'
import { SchoolHoursCard } from './SchoolHours'
import { RoutinesCard } from './RoutinesCard'

export interface DayViewProps {
  data: DayData
  state: 'loading' | 'error' | 'ready'
  caption: string
  kind: DayKind
  onKind: (kind: DayKind) => void
  missing: ReadonlySet<DayKind>
  columns: DayColumn[]
  /** The columns come from the bell list, not today's profile. */
  preview: boolean
  /** HH:MM in the school's zone, when the columns are today's. */
  now?: string
  canCreate: boolean
  canEdit: boolean
  schoolId?: string
  canDelete?: boolean
  canEditCalendar: boolean
  stepState: SetupStepState | undefined
  onAdd: () => void
  onUseOnDates: (bellScheduleId: string) => void
}

const CARD = 'rounded-[14px] bg-[rgb(var(--background-secondary))] shadow-[0_0_0_1px_rgb(var(--border-primary)/0.35)]'

export function DayNotice({ data, show }: { data: DayData; show: boolean }) {
  const { k, date } = useDayText()
  if (!show) return null
  if (data.notInYear) {
    return (
      <Notice title={k('notInYear')}>
        <span>{k('notInYearBody')}</span>
      </Notice>
    )
  }
  const c = data.profile?.classification
  const key = c === 'weekend' || c === 'holiday' || c === 'vacation' ? c : 'other'
  return (
    <Notice title={k(`closed.${key}`)}>{data.nextSchoolDay && <span>{k('nextSchoolDay', { date: date(data.nextSchoolDay) })}</span>}</Notice>
  )
}

function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl bg-[rgb(var(--background-tertiary))] px-3.5 py-3">
      <CalendarOff className="mt-0.5 h-5 w-5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
      <span className="flex flex-col gap-0.5 text-phone-footnote text-[rgb(var(--text-secondary))]">
        <b className="text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{title}</b>
        {children}
      </span>
    </div>
  )
}

export function KindControl({ kind, onKind, missing }: Pick<DayViewProps, 'kind' | 'onKind' | 'missing'>) {
  const { k } = useDayText()
  return (
    <div className="flex flex-col items-end gap-1">
      <SegmentedControl
        aria-label={k('show')}
        value={kind}
        onChange={(v) => onKind(v as DayKind)}
        tabs={DAY_KINDS.map((id) => ({ id, label: k(`kinds.${id}`), disabled: missing.has(id) && id !== kind }))}
      />
      {DAY_KINDS.some((id) => missing.has(id)) && (
        <span className="text-xs text-[rgb(var(--text-tertiary))]">
          {DAY_KINDS.filter((id) => missing.has(id))
            .map((id) => k(`missing.${id}`))
            .join(' · ')}
        </span>
      )}
    </div>
  )
}

export function DeskDay(props: DayViewProps) {
  const { data, state, caption, kind, columns, preview, now, canCreate, canEdit, canDelete = false, schoolId, canEditCalendar, stepState, onAdd, onUseOnDates } = props
  const routinesOn = useAcadFlag('acadDayRoutines')
  const { t, k, time } = useDayText()
  const both = overlapOf(columns)
  const source = !preview ? (data.profile?.bell?.source ?? data.profile?.gradeBells?.[0]?.bell.source) : undefined
  const pinned = !preview ? pinnedBell(data.profile) : null
  const empty = data.bells.length === 0 && data.columns.length === 0
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-3.5 px-4 pb-9 pt-4 sm:px-7">
      <SetupSteps active="day" status={stepState ? { day: stepState } : {}} />
      <div className="flex flex-col gap-5 lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <PageHero variant="page" title={k('title')} description={caption || undefined} className="pb-0 md:pb-0" />
            {state === 'ready' && !empty && <KindControl {...props} />}
          </header>
          {state === 'loading' ? (
            <SettingsSkeleton rows={6} />
          ) : state === 'error' ? (
            <ErrorState size="card" title={k('loadFailed')} description={k('loadFailedBody')} action={<Button variant="secondary" onClick={data.retry}>{t('common:tryAgain')}</Button>} />
          ) : empty ? (
            <div className={cn(CARD, 'flex flex-col items-center gap-2 px-6 py-14 text-center')}>
              <h2 className="m-0 text-phone-headline font-semibold text-[rgb(var(--text-primary))]">{k('empty.title')}</h2>
              <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('empty.body')}</p>
              {canCreate && (
                <Button className="mt-2 min-h-11" onClick={onAdd}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {k('addShift')}
                </Button>
              )}
            </div>
          ) : (
            <>
              {!canEdit && <InlineAlert variant="info">{k('readOnly')}</InlineAlert>}
              <div className={cn(CARD, 'flex flex-col gap-3 px-3.5 pb-3 pt-2.5')}>
                {(source || preview) && (
                  <div className="flex justify-end">
                    {pinned ? <PinnedBell name={pinned} /> : <StatusBadge tone="neutral">{source ? k(`source.${source}`) : k('preview')}</StatusBadge>}
                  </div>
                )}
                <DayNotice data={data} show={kind === data.todayKind && data.columns.length === 0} />
                <Timeline columns={columns} now={now} nameOf={data.nameOf} label={k('timeline', { kind: k(`kinds.${kind}`) })} />
              </div>
            </>
          )}
        </div>
        {state === 'ready' && !empty && (
          <aside aria-label={k('shifts')} className="flex w-full flex-none flex-col gap-3 lg:w-80">
            {!preview && now && columns.length > 0 && <RightNowCard columns={columns} now={now} />}
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-phone-headline font-bold text-[rgb(var(--text-primary))]">{k('shifts')}</h2>
              {canCreate && (
                <Button variant="ghost" size="sm" className="min-h-11" onClick={onAdd}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {k('addShift')}
                </Button>
              )}
            </div>
            {data.cards.map((card) => (
              <ShiftCardLink key={card.bell.bellScheduleId} card={card} nameOf={data.nameOf} others={data.cards} enabled={data.enabled} canEdit={canEdit} />
            ))}
            {both && (
              <div className="flex gap-2.5 rounded-xl bg-[rgb(var(--tint-soft))] px-3 py-2.5 text-phone-footnote leading-4.5 text-[rgb(var(--tint-ink))]">
                <Users className="mt-px h-4 w-4 flex-none" aria-hidden="true" />
                <span>
                  <b>{k('overlap', { from: time(both.start), to: time(both.end) })}</b> {k('overlapBody')}
                </span>
              </div>
            )}
            <SchoolHoursCard canEdit={canEdit} />
            {routinesOn && schoolId && <RoutinesCard schoolId={schoolId} canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} today={data.today} />}
            {data.special.length > 0 && <SpecialDays data={data} canEditCalendar={canEditCalendar} onUseOnDates={onUseOnDates} />}
          </aside>
        )}
      </div>
    </div>
  )
}

function SpecialDays({ data, canEditCalendar, onUseOnDates }: { data: DayData; canEditCalendar: boolean; onUseOnDates: (id: string) => void }) {
  const text = useDayText()
  const { k } = text
  return (
    <section aria-labelledby="day-special" className={cn(CARD, 'overflow-hidden')}>
      <h2 id="day-special" className="m-0 px-3.5 pb-2 pt-3 text-phone-subhead font-bold text-[rgb(var(--text-primary))]">
        {k('special')}
      </h2>
      {data.special.map((bell) => {
        const tone = bell.dayType === 'testing' ? SPECIAL_TONE.testing : SPECIAL_TONE.other
        const Icon = tone.icon
        const name = dayTypeName(bell, k)
        return (
          <div key={bell.bellScheduleId} className="flex items-center gap-3 border-t border-[rgb(var(--separator))] px-3.5 py-2.5">
            <span aria-hidden="true" className={cn('grid h-8 w-8 flex-none place-items-center rounded-[10px]', tone.chip)}>
              <Icon className="h-4.5 w-4.5" strokeWidth={2} />
            </span>
            <span className="min-w-0 flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {name}
              <span className="block text-xs font-normal text-[rgb(var(--text-tertiary))]">{specialLine(bell, text)}</span>
            </span>
            {canEditCalendar && (
              <Button variant="ghost" size="sm" className="min-h-11" aria-label={k('useOnDatesLabel', { name })} onClick={() => onUseOnDates(bell.bellScheduleId)}>
                {k('useOnDates')}
              </Button>
            )}
          </div>
        )
      })}
    </section>
  )
}
