/**
 * Grades and classes on phones (canvas PhoneClasses): three figures, what to
 * check, a shift filter when the school runs shifts, then the grades by
 * stage; a grade opens its sheet. "Add a grade" is the dock's action.
 */
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Blocks, ChevronRight, DoorOpen, Plus, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { MobilePageFrame, SegmentedControl, cn, focusRing, type MobilePageBack } from '@edforge/ui'
import type { ClassesViewProps } from './DeskClasses'
import { canActOnCheck, checkHref, checkSearch, checkText } from './DeskClasses'
import type { CheckItem, GradeRow } from './grades'
import { groupByStage } from './stages'
import { Bubble, NEW_CLASSROOM_HREF, newClassroomSearch, ShiftIcon, StageIcon, stageSpan, useClassesText } from './parts'

const ALL = 'all'

function Stat({ icon: Icon, tone, value, label }: { icon: LucideIcon; tone: string; value: string; label: string }) {
  return (
    <div className="flex flex-1 flex-col gap-1.5 rounded-[14px] bg-[rgb(var(--background-secondary))] p-2.5">
      <span aria-hidden="true" className={cn('grid h-7 w-7 place-items-center rounded-lg text-[rgb(var(--text-inverted))]', tone)}>
        <Icon className="h-3.75 w-3.75" strokeWidth={2} />
      </span>
      <span className="text-xl font-extrabold tracking-tight tabular-nums text-[rgb(var(--text-primary))]">{value}</span>
      <span className="-mt-1.5 text-2xs text-[rgb(var(--text-tertiary))]">{label}</span>
    </div>
  )
}

function Row({ row, first, canEdit, canAddClassroom, onOpen }: { row: GradeRow; first: boolean; canEdit: boolean; canAddClassroom: boolean; onOpen: (code: string) => void }) {
  const { k, n } = useClassesText()
  const sub = row.classrooms === null ? '' : row.classrooms.length === 0 ? k('noClassroomPhone') : k('studentsCount', { count: row.students ?? 0, n: n(row.students ?? 0) })
  // The name and count on one line, the classes wrapping under them, so a long name or many classes never clip (#1069).
  const body = (
    <>
      {row.shift && <ShiftIcon shift={row.shift} size={26} />}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="min-w-0 truncate text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{row.name}</span>
          {sub && <span className="flex-none text-xs text-[rgb(var(--text-tertiary))]">{sub}</span>}
        </span>
        {row.classrooms?.length === 0
          ? canAddClassroom && <span className="inline-flex h-6 items-center self-start rounded-full bg-[rgb(var(--tint))] px-2.25 text-xs font-semibold text-[rgb(var(--text-inverted))]">{k('addClassroomPill')}</span>
          : row.groups &&
            row.groups.length > 0 && (
              <span className="flex flex-wrap gap-1">
                {row.groups.map((g) => (
                  <Bubble key={g.key} classroom={{ ...g, name: `${row.name} ${g.short}` }} size="phone" />
                ))}
              </span>
            )}
      </span>
    </>
  )
  const cls = cn('flex min-h-13 w-full items-start gap-2.5 px-3 py-2 text-left', !first && 'border-t border-[rgb(var(--separator))]')
  if (!canEdit) {
    return row.classrooms?.length === 0 && canAddClassroom ? (
      <Link to={NEW_CLASSROOM_HREF} search={newClassroomSearch(row.code) as never} className={cn(cls, focusRing)}>
        {body}
      </Link>
    ) : (
      <div className={cls}>{body}</div>
    )
  }
  return (
    <button type="button" onClick={() => onOpen(row.code)} className={cn(cls, focusRing)}>
      {body}
    </button>
  )
}

function CheckBanner({ checks, actionable }: { checks: CheckItem[]; actionable: boolean }) {
  const { k, n } = useClassesText()
  const first = checks[0]!
  const cls = cn('flex min-h-11 items-center gap-2.5 rounded-[14px] bg-[rgb(var(--state-warning-bg))] px-3 py-2.5 text-[rgb(var(--state-warning-fg))]')
  const body = (
    <>
      <span aria-hidden="true" className="grid h-6.5 w-6.5 flex-none place-items-center rounded-full bg-[rgb(var(--state-warning-mark))] text-phone-footnote font-extrabold text-[rgb(var(--text-inverted))]">
        {n(checks.length)}
      </span>
      <span className="flex-1 text-phone-footnote leading-4.25">
        <b>{k('toCheckBanner')}</b> · {checks.slice(0, 2).map((c) => checkText(c, k).title).join(', ')}
      </span>
      {actionable && <ChevronRight className="h-4 w-4 flex-none" aria-hidden="true" />}
    </>
  )
  return actionable ? (
    <Link to={checkHref(first)} search={checkSearch(first)} className={cn(cls, focusRing)}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

export function PhoneClasses({ data, state, caption, canOpen, canAdd, canAddClassroom, canEditShift, onOpen, onAdd, back }: ClassesViewProps & { back: MobilePageBack }) {
  const { k, n } = useClassesText()
  const [filter, setFilter] = useState(ALL)
  const shiftKey = (id: string | null, name: string) => id ?? `name:${name}`
  const rows = filter === ALL ? data.rows : data.rows.filter((r) => r.shift && shiftKey(r.shift.bellScheduleId, r.shift.name) === filter)
  const groups = groupByStage(rows, (r) => r.code)
  const totals = data.totals
  const first = data.checks[0]
  return (
    <MobilePageFrame
      chrome="pushed"
      title={k('title')}
      subtitle={caption || undefined}
      back={back}
      state={state}
      onRetry={data.retry}
      errorTitle={k('loadFailed')}
      primaryAction={canAdd ? { label: k('addGrade'), icon: Plus, onPress: onAdd } : undefined}
    >
      {data.rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
          <h2 className="m-0 text-phone-headline font-semibold text-[rgb(var(--text-primary))]">{k('empty.title')}</h2>
          <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('empty.body')}</p>
        </div>
      ) : (
        // Room under the last grade for the floating Add a grade button (#1069).
        <div className={cn('flex flex-col gap-2.5', canAdd && 'pb-20')}>
          <div className="flex gap-2">
            <Stat icon={Blocks} tone="bg-[linear-gradient(135deg,rgb(var(--crayon-red)),rgb(var(--crayon-red-ink)))]" value={n(data.rows.length)} label={k('stat.grades', { count: data.rows.length })} />
            {totals && (
              <>
                <Stat icon={DoorOpen} tone="bg-[linear-gradient(135deg,rgb(var(--crayon-blue)),rgb(var(--crayon-blue-ink)))]" value={n(totals.classrooms)} label={k('stat.classrooms', { count: totals.classrooms })} />
                <Stat icon={Users} tone="bg-[linear-gradient(135deg,rgb(var(--crayon-green)),rgb(var(--state-success-fg)))]" value={n(totals.students)} label={k('stat.students', { count: totals.students })} />
              </>
            )}
          </div>

          {first && (
            <CheckBanner checks={data.checks} actionable={canActOnCheck(first, { canAddClassroom, canEditShift })} />
          )}

          {data.shifts.length > 1 && (
            <SegmentedControl
              aria-label={k('filterLabel')}
              value={filter}
              onChange={setFilter}
              tabs={[
                { id: ALL, label: k('filterAll') },
                ...data.shifts.map((s) => ({
                  id: shiftKey(s.bellScheduleId, s.name),
                  label: (
                    <span className="inline-flex items-center gap-1">
                      <ShiftIcon shift={s} size={20} className="bg-transparent" />
                      {s.name}
                    </span>
                  ),
                  ariaLabel: s.name,
                })),
              ]}
              className="w-full [&>*]:flex-1"
            />
          )}

          {groups.map((group) => (
            <section key={group.stage.id} aria-labelledby={`p-stage-${group.stage.id}`} className="flex flex-col">
              <h2 id={`p-stage-${group.stage.id}`} className="m-0 flex items-center gap-2 px-1 pb-1.5 pt-3.5">
                <StageIcon stage={group.stage} size="phone" />
                <span className="text-phone-footnote font-bold text-[rgb(var(--text-primary))]">{k(`stages.${group.stage.id}`)}</span>
                {group.stage.id !== 'other' && <span className="text-xs text-[rgb(var(--text-tertiary))]">{stageSpan(group.items.map((r) => r.name), k)}</span>}
              </h2>
              <div className="overflow-hidden rounded-[14px] bg-[rgb(var(--background-secondary))]">
                {group.items.map((row, i) => (
                  <Row key={row.code} row={row} first={i === 0} canEdit={canOpen} canAddClassroom={canAddClassroom} onOpen={onOpen} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </MobilePageFrame>
  )
}
