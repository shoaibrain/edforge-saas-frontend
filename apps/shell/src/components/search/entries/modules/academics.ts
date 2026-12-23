import { ClipboardCheck, UserPlus } from 'lucide-react'
import type { SearchModule } from '../types'

export const academics: SearchModule = {
  id: 'academics',
  lists: [{ source: 'student', path: '/academics/students', label: 'search.scope.student' }],
  entries: [
    {
      id: 'admit',
      kind: 'action',
      title: 'search.action.admit',
      icon: UserPlus,
      href: '/academics/students/new',
      permission: { action: 'create', resource: 'students' },
      requiresActiveSchool: true,
      usual: { admin: 1 },
    },
    {
      id: 'take-attendance',
      kind: 'action',
      title: 'search.action.attendance',
      icon: ClipboardCheck,
      href: '/academics/classrooms',
      permission: { action: 'create', resource: 'attendance' },
      requiresActiveSchool: true,
      usual: { teacher: 1 },
    },
  ],
}
