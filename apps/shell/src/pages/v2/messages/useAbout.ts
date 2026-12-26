/** "About Penelope · Grade 8 B": whom a family conversation is about, for the ids the person may read. */
import { useQueries, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { apiGet } from '@edforge/api-client'
import type { Conversation } from '@edforge/api-client/hooks'
import { useParentChildren } from '../../../hooks/useParentChildren'
import { roleRequest } from '../../../lib/portal-role'
import type { MessagesPersona } from './segments'

interface Child {
  firstName: string
  grade?: string
  section?: string
}

interface ClassPage {
  items: { studentId: string; classSection?: string }[]
  hasMore?: boolean
  lastEvaluatedKey?: string
}

/** The class letters of the named students of one grade, a page at a time until all of them are read. */
async function classLetters(schoolId: string, gradeLevel: string, wanted: readonly string[]): Promise<Record<string, string>> {
  const left = new Set(wanted)
  const letters: Record<string, string> = {}
  let cursor: string | undefined
  do {
    const page = await apiGet<ClassPage>('/academics/students', { schoolId, gradeLevel, include: 'classSection', limit: 100, ...(cursor && { cursor }) }, { meta: { roleContext: 'Staff', gracefulDegradation: true } })
    for (const s of page.items) {
      if (left.delete(s.studentId) && s.classSection) letters[s.studentId] = s.classSection
    }
    cursor = page.hasMore ? page.lastEvaluatedKey : undefined
  } while (cursor && left.size > 0)
  return letters
}

export function useAbout(schoolId: string, persona: MessagesPersona, conversations: readonly Conversation[]): (c: Conversation) => string | undefined {
  const { t } = useTranslation('messages')
  const parent = persona === 'parent'
  const mine = useParentChildren()
  // The class letter is behind a switch of its own: without it the line keeps the grade.
  const mineLetters = useQuery({
    queryKey: ['messages', 'about-class', schoolId, 'mine'],
    queryFn: () => apiGet<ClassPage>('/academics/students', { schoolId, include: 'classSection', limit: 50 }, roleRequest('Parent')),
    enabled: parent,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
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
  const byGrade = new Map<string, string[]>()
  read.forEach((r, i) => {
    const grade = r.data?.currentGradeLevel
    if (grade) byGrade.set(grade, [...(byGrade.get(grade) ?? []), ids[i]!])
  })
  const classes = useQueries({
    queries: [...byGrade].map(([grade, wanted]) => ({
      queryKey: ['messages', 'about-class', schoolId, grade, [...wanted].sort()],
      queryFn: () => classLetters(schoolId, grade, wanted),
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  })
  const letters: Record<string, string> = Object.assign({}, ...classes.map((q) => q.data))
  return (c) => {
    if (!c.studentId) return undefined
    let child: Child | undefined
    if (parent) {
      const found = mine.children.find((k) => k.studentId === c.studentId)
      child = found && { firstName: found.firstName, grade: found.gradeLevel, section: mineLetters.data?.items.find((k) => k.studentId === c.studentId)?.classSection }
    } else {
      const found = read[ids.indexOf(c.studentId)]?.data
      child = found && { firstName: found.firstName, grade: found.currentGradeLevel, section: letters[c.studentId] }
    }
    if (!child) return undefined
    if (!child.grade || !/^\d+$/.test(child.grade)) return t('aboutChild', { name: child.firstName })
    return child.section
      ? t('aboutClass', { name: child.firstName, grade: child.grade, section: child.section })
      : t(parent && mineLetters.isError ? 'aboutGradeUnread' : 'aboutGrade', { name: child.firstName, grade: child.grade })
  }
}
