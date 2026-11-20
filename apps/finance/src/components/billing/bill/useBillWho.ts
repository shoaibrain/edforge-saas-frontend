/**
 * Who the page bills: the Who tokens, the families and grade counts the
 * field searches, and the roster when a family or a mix of grades and
 * students needs it. A link with ?studentId=&studentName= opens on that child.
 */
import { useMemo, useState } from 'react'
import { useEnrolledStudents, useFamiliesMembers, useGradeCounts, useSchoolFamilies } from '@edforge/finance-services'
import { resolveWho, type WhoStudent, type WhoToken } from '../../../lib/finance'
import { compareGrades } from '../generate-invoice/selection'

export function useBillWho(schoolId: string, initial?: { studentId: string; studentName?: string }) {
  const [tokens, setTokens] = useState<WhoToken[]>(() =>
    initial?.studentId ? [{ kind: 'student', studentId: initial.studentId, name: initial.studentName ?? '' }] : [],
  )
  const families = useSchoolFamilies(schoolId)
  const counts = useGradeCounts(schoolId)
  const familyIds = tokens.filter((t): t is Extract<WhoToken, { kind: 'family' }> => t.kind === 'family').map((t) => t.familyId)
  const memberQueries = useFamiliesMembers(schoolId, familyIds)
  const hasGrades = tokens.some((t) => t.kind === 'grade')
  // Grades need their students too: a run is sent in groups of students (see useBillMany).
  const needRoster = familyIds.length > 0 || hasGrades || counts.data === null || tokens.some((t) => t.kind === 'student' && !t.grade)
  const rosterQuery = useEnrolledStudents(schoolId, { enabled: needRoster })

  const roster = useMemo<WhoStudent[] | undefined>(
    () => rosterQuery.data?.map((s) => ({ studentId: s.studentId, name: s.fullName, grade: s.currentGradeLevel })),
    [rosterQuery.data],
  )
  const grades = useMemo(() => {
    if (counts.data) return [...counts.data].map((c) => ({ grade: c.gradeLevel, count: c.count })).sort((a, b) => compareGrades(a.grade, b.grade))
    const byGrade = new Map<string, number>()
    for (const s of roster ?? []) if (s.grade) byGrade.set(s.grade, (byGrade.get(s.grade) ?? 0) + 1)
    return [...byGrade].map(([grade, count]) => ({ grade, count })).sort((a, b) => compareGrades(a.grade, b.grade))
  }, [counts.data, roster])

  const membersKey = memberQueries.map((q) => q.dataUpdatedAt).join(',')
  const members = useMemo(() => {
    const map = new Map<string, WhoStudent[] | undefined>()
    familyIds.forEach((id, i) => map.set(id, memberQueries[i]?.data?.map((m) => ({ studentId: m.studentId, name: m.studentName }))))
    return map
    // eslint-disable-next-line react-hooks/exhaustive-deps -- memberQueries is a new array each render; its data changes with membersKey
  }, [familyIds.join(','), membersKey])

  const resolved = useMemo(() => resolveWho(tokens, members, needRoster ? roster : undefined), [tokens, members, roster, needRoster])
  // A deep-linked child's name arrives with the roster when the link had none.
  const named = useMemo(
    () => tokens.map((t) => (t.kind === 'student' && (!t.name || !t.grade) ? { ...t, name: t.name || (roster?.find((s) => s.studentId === t.studentId)?.name ?? ''), grade: t.grade ?? roster?.find((s) => s.studentId === t.studentId)?.grade } : t)),
    [tokens, roster],
  )

  return { tokens: named, setTokens, families: families.data ?? [], grades, resolved, loading: resolved.pending || (needRoster && rosterQuery.isLoading) }
}
