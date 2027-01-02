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
  lastName?: string
  number?: string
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

export interface About {
  /** The line in a list row: "About Anna · Grade 5 A". */
  line: (c: Conversation) => string | undefined
  /** The line over a thread on its own page: full name, class and student number, with the child to draw beside it. */
  full: (c: Conversation) => { line: string; face: { id: string; name: string } } | undefined
}

export function useAbout(schoolId: string, persona: MessagesPersona, conversations: readonly Conversation[]): About {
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
      queryFn: () => apiGet<{ firstName: string; lastName?: string; studentNumber?: string; currentGradeLevel?: string }>(`/academics/students/${encodeURIComponent(id)}`, { schoolId }, { meta: { roleContext: 'Staff', gracefulDegradation: true } }),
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
  const childOf = (c: Conversation): Child | undefined => {
    if (!c.studentId) return undefined
    if (parent) {
      const found = mine.children.find((k) => k.studentId === c.studentId)
      return found && { firstName: found.firstName, grade: found.gradeLevel, section: mineLetters.data?.items.find((k) => k.studentId === c.studentId)?.classSection }
    }
    const found = read[ids.indexOf(c.studentId)]?.data
    return found && { firstName: found.firstName, lastName: found.lastName, number: found.studentNumber, grade: found.currentGradeLevel, section: letters[c.studentId] }
  }
  const words = (child: Child, name: string): string => {
    if (!child.grade || !/^\d+$/.test(child.grade)) return t('aboutChild', { name })
    return child.section
      ? t('aboutClass', { name, grade: child.grade, section: child.section })
      : t(parent && mineLetters.isError ? 'aboutGradeUnread' : 'aboutGrade', { name, grade: child.grade })
  }
  return {
    line: (c) => {
      const child = childOf(c)
      return child && words(child, child.firstName)
    },
    full: (c) => {
      const child = childOf(c)
      if (!child) return undefined
      const name = [child.firstName, child.lastName].filter(Boolean).join(' ')
      const number = child.number && (child.number.startsWith('ID ') ? child.number : t('studentNumber', { number: child.number }))
      return { line: [words(child, name), number].filter(Boolean).join(' · '), face: { id: c.studentId!, name } }
    },
  }
}
