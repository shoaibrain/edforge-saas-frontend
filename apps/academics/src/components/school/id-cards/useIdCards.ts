import { useQueries } from '@tanstack/react-query'
import { studentDocumentKeys } from '../../../hooks/useStudentDocuments'
import { useAcademicYears } from '../../../hooks/useSchool'
import { useSection, useSectionRoster } from '../../../hooks/useSections'
import { getStudentDocuments } from '../../../services/academic-files.service'
import type { StudentDocument } from '../../../types/wave1'

export interface CardStudent {
  id: string
  name: string
  number: string
}

/** The server's own rule for a photo it can print (ID_CARD_PHOTO_MAX_BYTES, JPEG or PNG); any other prints an empty box. */
export function printsPhoto(docs: readonly StudentDocument[], schoolId: string): boolean {
  return docs.some(
    (d) => d.documentType === 'photo' && d.schoolId === schoolId && d.status !== 'pending' && d.fileSize <= 2 * 1024 * 1024 && /^image\/(jpeg|png)$/.test(d.fileType),
  )
}

export function useIdCards(sectionId: string, schoolId: string, enabled: boolean) {
  // The classroom's name and size head every state, the refused ones too; its students only a printer's.
  const section = useSection({ sectionId, schoolId, enabled: !!schoolId })
  const roster = useSectionRoster({ sectionId, schoolId, enabled })
  const years = useAcademicYears(schoolId, enabled)
  const students: CardStudent[] = (roster.data?.students ?? [])
    .map((s) => ({ id: s.studentId, name: s.studentName ?? s.studentNumber ?? s.studentId, number: s.studentNumber ?? '' }))
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || a.name.localeCompare(b.name))
  const photos = useQueries({
    queries: students.map((s) => ({
      queryKey: studentDocumentKeys.list(s.id, schoolId),
      queryFn: () => getStudentDocuments(s.id, schoolId),
      enabled,
      staleTime: 5 * 60 * 1000,
    })),
  })
  const photosFailed = photos.some((q) => q.isError)
  // Null until every student's answer is in: a part answer would read as "has no photo".
  const withoutPhoto = photos.every((q) => q.data) ? new Set(students.filter((_, i) => !printsPhoto(photos[i]!.data!.items, schoolId)).map((s) => s.id)) : null

  return {
    section: section.data,
    students,
    validUntil: years.data?.find((y) => y.yearId === section.data?.academicYearId)?.endDate?.slice(0, 10) ?? null,
    withoutPhoto,
    photosFailed,
    retryPhotos: () => photos.filter((q) => q.isError).forEach((q) => void q.refetch()),
    loading: section.isPending || roster.isPending || years.isPending,
    failed: !section.data || !roster.data || !years.data ? section.isError || roster.isError || years.isError : false,
    retry: () => void Promise.all([section.refetch(), roster.refetch(), years.refetch()]),
    updatedAt: roster.dataUpdatedAt,
  }
}
