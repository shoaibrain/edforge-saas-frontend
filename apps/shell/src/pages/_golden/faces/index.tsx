/**
 * Faces golden page (S1-layouts): the Faces kit (RollCall, RC-1..RC-8) as the locked
 * `academics-classes-rollcall` frame draws it, Grade 8 B at Alder Ridge School on Wed Feb 10, 2027.
 * The design gate calibrates the Faces layout on this page. `?state=` picks the frame:
 * default, saved, empty, offline, and from Academics hand-in 23 notes, saving, changing and save-error.
 */
import { useEffect, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { PenLine, UserCheck, X } from 'lucide-react'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { cn, EmptyState, RollCall, useIsPhone, useMediaQuery, useShellTaskBarShown, useTaskFrame, type AttendanceMarkChange } from '@edforge/ui'
import { FACES_STATES, TIME_ZONE, at, facesRoll, type FacesState } from './roll'

function readState(search: Record<string, unknown>): FacesState {
  const s = search.state
  return FACES_STATES.includes(s as FacesState) ? (s as FacesState) : 'default'
}

function SavedChrome() {
  // The saved page is pushed (2.0.2): the dock is Back to the class and the Change attendance pill.
  useEffect(() => {
    const handle = publishPhoneChrome({
      chrome: 'pushed',
      title: 'Grade 8 B attendance',
      hideTabBar: false,
      pageBack: { label: 'Grade 8 B', onPress: () => window.history.back() },
      secondaryAction: { label: 'Change attendance', icon: PenLine, onPress: () => undefined },
    })
    return () => handle.release()
  }, [])
  return null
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
  const coarse = useMediaQuery('(hover: none) and (pointer: coarse)')
  const ipad = !phone && coarse
  const sub = (
    <p
      className={
        taskBar
          ? 'mb-4 mt-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]'
          : phone
            ? 'mb-4 mt-3.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]'
            : cn('mt-1 text-sm leading-5 text-[rgb(var(--text-secondary))]', ipad ? 'mb-4' : 'mb-0')
      }
    >
      {empty ? 'Wednesday, February 10, 2027' : 'Wednesday, February 10, 2027 · 17 students'}
    </p>
  )
  const body = empty ? (
    <>
      <EmptyState
        size="page"
        icon={<UserCheck />}
        title="No students in Grade 8 B yet"
        description="Attendance opens once the office adds students to this class. Nothing to do here today."
      />
    </>
  ) : (
    <>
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
  const desktop = !phone && !coarse
  // The task column is 760 wide on touch screens (the frame's ipadMax); a desktop task, and the saved page, run the pane's width.
  return (
    <div className={cn('mx-auto w-full md:[--attendance-bleed:2rem]', !(saved && ipad) && 'touch:max-w-190', !taskBar && (saved && ipad ? 'pt-12' : 'pt-2'))}>
      {saved ? <SavedChrome /> : <TaskChrome />}
      {taskBar ? (
        sub
      ) : (
        <div className={cn('flex items-center gap-4', desktop && 'mb-5')}>
          <div className="min-w-0 flex-1">
            <h1
              className={cn(
                'ef-display m-0 font-[650] text-[rgb(var(--text-primary))]',
                saved && ipad ? 'text-2xl leading-7.5' : 'text-3xl leading-9',
              )}
            >
              {title}
            </h1>
            {sub}
          </div>
          {saved && desktop && (
            <button type="button" className="inline-flex h-11 flex-none items-center gap-1.5 px-4 text-sm font-semibold leading-5.5 text-[rgb(var(--tint))]" onClick={() => undefined}>
              <PenLine aria-hidden="true" className="h-4.5 w-4.5" />
              Change attendance
            </button>
          )}
        </div>
      )}
      {body}
      {empty && !desktop && (
        // The task's way out stays on an empty roll (the frame keeps the foot's Cancel lead).
        <>
          <div aria-hidden="true" className="ef-savebar-room" />
          <div className="ef-savebar" data-device={phone ? 'phone' : 'ipad'}>
            <button type="button" className="circ ef-glass-clear" onClick={() => window.history.back()} aria-label={phone ? 'Cancel' : undefined}>
              <X aria-hidden="true" />
              <span className="nm">Cancel</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}
