/** "About Penelope · Grade 8": whom a family conversation is about, for the ids the person may read. */
import { useQueries } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiGet } from '@edforge/api-client'
import type { Conversation } from '@edforge/api-client/hooks'
import { useParentChildren } from '../../../hooks/useParentChildren'
import type { MessagesPersona } from './segments'

interface Child {
  firstName: string
  grade?: string
}

export function useAbout(schoolId: string, persona: MessagesPersona, conversations: readonly Conversation[]): (c: Conversation) => string | undefined {
  const { t } = useTranslation('messages')
  const parent = persona === 'parent'
  const mine = useParentChildren()
  const staff = persona !== 'parent' && persona !== 'student'
  const ids = staff ? [...new Set(conversations.flatMap((c) => (c.studentId ? [c.studentId] : [])))] : []
  const read = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['messages', 'about', schoolId, id],
      queryFn: () => apiGet<{ firstName: string; currentGradeLevel?: string }>(`/academics/students/${encodeURIComponent(id)}`, { schoolId }, { meta: { roleContext: 'Staff', gracefulDegradation: true } }),
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  })
  return (c) => {
    if (!c.studentId) return undefined
    let child: Child | undefined
    if (parent) {
      const found = mine.children.find((k) => k.studentId === c.studentId)
      child = found && { firstName: found.firstName, grade: found.gradeLevel }
    } else {
      const found = read[ids.indexOf(c.studentId)]?.data
      child = found && { firstName: found.firstName, grade: found.currentGradeLevel }
    }
    if (!child) return undefined
    return child.grade && /^\d+$/.test(child.grade) ? t('aboutGrade', { name: child.firstName, grade: child.grade }) : t('aboutChild', { name: child.firstName })
  }
}
