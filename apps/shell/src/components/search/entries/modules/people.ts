import { CalendarCheck } from 'lucide-react'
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
  ],
}
