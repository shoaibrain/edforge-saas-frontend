/** The way into parent-teacher meetings from Classes: only while acadPtm is on, and only for staff who use it. */
import { useNavigate } from '@tanstack/react-router'
import { CalendarClock } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { useMeetingRole, useMeetingsOn } from './useMeetings'
import { useMeetingsText } from './meetingsText'

export function MeetingsLink() {
  const on = useMeetingsOn()
  const role = useMeetingRole(useActiveSchoolId() || '')
  const { m } = useMeetingsText()
  const navigate = useNavigate()
  if (!on || !(role.manager || role.teacher)) return null
  return (
    <Button variant="ghost" size="sm" onClick={() => void navigate({ to: '/meetings', search: {} as never })}>
      <CalendarClock className="h-4 w-4" aria-hidden="true" />
      {m('title')}
    </Button>
  )
}
