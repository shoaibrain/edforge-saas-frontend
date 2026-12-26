import { BookCheck, ClipboardCheck, UserPlus } from 'lucide-react'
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
    // The school Gradebook has no drawn place; search is its way in.
    {
      id: 'gradebook',
      kind: 'page',
      title: 'search.page.gradebook',
      icon: BookCheck,
      href: '/academics/classrooms?tab=gradebook',
      permission: { action: 'view', resource: 'grades' },
      roles: ['admin', 'principal', 'vice-principal', 'teacher', 'staff', 'counselor'],
      requiresActiveSchool: true,
    },
  ],
}
