import { CalendarCheck, DoorOpen } from 'lucide-react'
import type { SearchModule } from '../types'

export const people: SearchModule = {
  id: 'people',
  lists: [{ source: 'staff', path: '/people/staff', label: 'search.scope.staff' }],
  entries: [
    {
      id: 'approve-leave',
      kind: 'action',
      title: 'search.action.leave',
      icon: CalendarCheck,
      href: '/people/leave',
      roles: ['admin', 'principal'],
      permission: { action: 'manage', resource: 'staff' },
      requiresActiveSchool: true,
      usual: { principal: 1, admin: 3 },
    },
    // No page draws a button to gate times; search is the way there (N-5).
    {
      id: 'staff-attendance-gate',
      kind: 'action',
      title: 'search.action.staffGate',
      icon: DoorOpen,
      href: '/people/attendance?view=gate',
      roles: ['admin', 'principal', 'vice-principal'],
      permission: { action: 'view', resource: 'staff' },
      requiresActiveSchool: true,
      requiresSchoolFeature: 'staffAttendance',
    },
  ],
}
