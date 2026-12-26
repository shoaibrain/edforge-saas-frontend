/**
 * The one save that adds a whole class. The request id stays the same while the
 * answers do, so "Try again" after a lost answer can't add the class twice.
 */
import { useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { sectionKeys } from '../../../../hooks/useSections'
import { apiPost } from '../../../../lib/api'

/** A whole class in one save (POST /academics/sections?mode=add-class, edforge#2661, behind acadAddClass). */
export interface AddClassBody {
  requestId: string
  schoolId: string
  academicYearId: string
  gradeLevel: string
  sectionLetter: string
  copyFromSectionLetter: string
  classTeacherId?: string
  maxEnrollment: number
  locationId?: string
}

export interface AddedClass {
  gradeLevel: string
  sectionLetter: string
  registerSectionId: string | null
  sections: { sectionId: string; courseId: string; courseName: string; primaryTeacherId?: string }[]
  replayed: boolean
}

export function useAddSection() {
  const queryClient = useQueryClient()
  const sent = useRef<{ key: string; requestId: string }>(undefined)
  const mutation = useMutation<AddedClass, unknown, Omit<AddClassBody, 'requestId'>>({
    mutationFn: (body) => {
      const key = JSON.stringify(body)
      if (sent.current?.key !== key) sent.current = { key, requestId: crypto.randomUUID() }
      return apiPost<AddedClass>('/academics/sections?mode=add-class', { ...body, requestId: sent.current.requestId })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: sectionKeys.all }),
  })
  return mutation
}
