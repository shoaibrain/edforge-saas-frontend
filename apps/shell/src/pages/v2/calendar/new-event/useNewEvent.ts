/** Adding an event from the calendar: whether this person may, and what they have written so far. */
import { useState } from 'react'
import { useFeature } from '@edforge/api-client/features'
import type { CalendarItem } from '@edforge/ui'
import { useSchoolBell, type AddKind } from '../../../../components/calendar'
import type { V2Role } from '../../../../config/nav-v2'
import { useShell } from '../../../../lib/shell-context'
import type { PlaceInTime } from '../usePlaceInTime'
import type { SchoolClock } from '../useSchoolClock'
import { addKinds, draftItem, firstDraft, type Draft } from './draft'
import { useAddEvent, type Adding } from './useAddEvent'

export interface NewEventForm {
  /** This person may add something. */
  allowed: boolean
  open: boolean
  /** The form has been opened here: it stays mounted so it can close, and reads nothing before. */
  used: boolean
  kinds: readonly AddKind[]
  draft: Draft
  /** The draft where it would land, for the view behind the form. */
  item: CalendarItem | undefined
  adding: Adding
  /** This school may keep a whole-school event from its families. */
  canHide: boolean
  write: (draft: Draft) => void
  start: () => void
  close: () => void
}

/** The form's own place is in the address (`add=1`), so Back closes it and Today can link to it. */
export function useNewEvent(role: V2Role, place: PlaceInTime, clock: SchoolClock, online: boolean): NewEventForm {
  const { activeSchoolId } = useShell()
  const kinds = addKinds(role)
  const allowed = useFeature('acadCalendarAddEvent') && kinds.length > 0 && !!activeSchoolId
  const canHide = useFeature('acadCalendarFamilyVisibility')
  const open = allowed && place.add
  const [written, setWritten] = useState<Draft>()
  const [used, setUsed] = useState(false)
  if (open && !used) setUsed(true)
  const kept = open ? written : undefined
  const date = kept?.date ?? (place.day < clock.date ? clock.date : place.day)
  const { bell } = useSchoolBell(open ? date : '')
  const draft = kept ?? firstDraft(kinds.length ? kinds : ['school'], date, clock, bell)
  const adding = useAddEvent(activeSchoolId ?? '', online, () => {
    setWritten(undefined)
    place.move({ day: draft.date })
  })

  return {
    allowed,
    open,
    used,
    kinds,
    draft,
    item: open ? draftItem(draft) : undefined,
    adding,
    canHide,
    write: setWritten,
    start: () => {
      setWritten(undefined)
      adding.clear()
      place.open({ all: place.all, add: true })
    },
    close: () => {
      setWritten(undefined)
      place.move({ all: place.all })
    },
  }
}
