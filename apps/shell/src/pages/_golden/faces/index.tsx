/**
 * Faces golden page (S1-layouts): the Faces kit (RollCall, RC-1..RC-8) as the locked
 * `academics-classes-rollcall` frame draws it, Grade 8 B at Alder Ridge School on Wed Feb 10, 2027.
 * The design gate calibrates the Faces layout on this page. `?state=` picks the frame:
 * default, saved, empty, offline, and from Academics hand-in 23 notes, saving, changing and save-error.
 */
import { useMemo, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { UserCheck } from 'lucide-react'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { cn, EmptyState, RollCall, useIsPhone, useShellTaskBarShown, useTaskFrame, type AttendanceMarkChange } from '@edforge/ui'
import { FACES_STATES, TIME_ZONE, at, facesRoll, type FacesState } from './roll'

function readState(search: Record<string, unknown>): FacesState {
  const s = search.state
  return FACES_STATES.includes(s as FacesState) ? (s as FacesState) : 'default'
}

function TaskChrome() {
  // A v2 task (DK-16): the title bar shows the title alone, the roll's foot carries Cancel.
  useDockPlace({ shape: 'task', kind: 'Section' })
  useTaskFrame({ title: 'Attendance · 8 B', onCancel: () => window.history.back() })
  return null
}

export default function FacesGolden() {
  useFramePage()
  const state = useRouterState({ select: (s) => readState(s.location.search as Record<string, unknown>) })
  const [roll, setRoll] = useState(() => facesRoll(state))
  const mark = (c: AttendanceMarkChange) =>
    setRoll((prev) => prev.map((e) => (e.personId === c.personId ? { ...e, attendanceEventCategoryDescriptor: c.attendanceEventCategoryDescriptor, arrivalTime: c.arrivalTime ?? null } : e)))
  const saved = state === 'saved'
  const taskBar = useShellTaskBarShown() && !saved
  const phone = useIsPhone()
  const title = 'Grade 8 B attendance'
  const empty = state === 'empty'
  const sub = useMemo(
    () => (
      <p
        className={
          taskBar
            ? 'mb-4 mt-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]'
            : phone
              ? 'mb-4 mt-3.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]'
              : 'mb-4 mt-1 text-sm leading-5 text-[rgb(var(--text-secondary))]'
        }
      >
        {empty ? 'Wednesday, February 10, 2027' : 'Wednesday, February 10, 2027 · 17 students'}
      </p>
    ),
    [taskBar, empty, phone],
  )
  const body = empty ? (
    <>
      {sub}
      <EmptyState
        size="page"
        icon={<UserCheck />}
        title="No students in Grade 8 B yet"
        description="Attendance opens once the office adds students to this class. Nothing to do here today."
      />
    </>
  ) : (
    <>
      {sub}
      <RollCall
        kind="everyday"
        roll={roll}
        onMark={mark}
        label="Grade 8 B"
        saveLabel={state === 'changing' ? 'Save changes' : 'Save attendance'}
        onSave={() => undefined}
        saving={state === 'saving'}
        saveFail={state === 'save-error' ? { title: "Couldn't save attendance.", detail: 'Your marks are kept.' } : undefined}
        pending={state === 'offline'}
        saved={saved}
        changeNote={
          state === 'changing' ? 'Changing the 9:41 AM save. Simon Myers came in at 10:46 AM, so his parents’ 11:00 AM message says he’s late, not absent.' : undefined
        }
        savedNote="Saved at 9:41 AM. Parents of absent students get a message at 11:00 AM. You can change attendance until the day closes."
        onAddReason={() => undefined}
        onCancel={() => window.history.back()}
        notes={state === 'notes' ? ['Absent yesterday: Naomi Thompson', "Note from Wyatt Campbell's family: leaves at 1:00 PM for the dentist."] : undefined}
        leaveLine={empty ? undefined : 'Sick leave asked until Friday: Zoe Morris'}
        viewerId="golden"
        locale="en-US"
        timeZone={TIME_ZONE}
        now={() => new Date(at('10:48'))}
      />
    </>
  )
  // The task column is 760 wide on touch screens (the frame's ipadMax); a desktop task runs the pane's width.
  return (
    <div className={cn('mx-auto w-full md:[--attendance-bleed:2rem] touch:max-w-190', !taskBar && 'pt-2')}>
      {!saved && <TaskChrome />}
      {!taskBar && (
        <div className="flex items-start gap-4">
          <h1 className="ef-display m-0 flex-1 text-3xl font-[650] leading-9 text-[rgb(var(--text-primary))]">{title}</h1>
          {saved && !phone && (
            <button type="button" className="mt-1.5 text-sm font-semibold leading-5.5 text-[rgb(var(--tint))]" onClick={() => undefined}>
              Change attendance
            </button>
          )}
        </div>
      )}
      {body}
    </div>
  )
}
