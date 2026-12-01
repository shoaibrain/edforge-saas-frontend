import { useNavigate, useRouter } from '@tanstack/react-router'
import type { StudentsModuleSearch } from '../../../../lib/school/students-search'

/** The student record's URL state on a phone: a tab as a focused screen, the result card, the family it was opened from. */
export interface StudentSearch {
  tab?: 'profile' | 'enrollment' | 'family' | 'documents' | 'results' | 'classes'
  card?: string
  family?: string
}

type To = { to: '/students'; search: StudentsModuleSearch } | { to: '/students/$studentId'; params: { studentId: string }; search?: StudentSearch } | { to: '/students/new'; search: { sibling?: string } }

/** A row's link: a real href for long-press and new tabs, and an in-app push on tap. */
export function usePush() {
  const navigate = useNavigate()
  const router = useRouter()
  return (to: To) => ({
    href: router.buildLocation(to as never).publicHref,
    onPress: () => void navigate(to as never),
  })
}
