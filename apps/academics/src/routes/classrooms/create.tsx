/**
 * Add classroom — /classrooms/create, optionally `?grade=<code>` from a grade's "Add first class".
 * `?add=section` is Classes' Add a section: the one-save page while acadAddClass is on, today's form otherwise.
 */
import { useAcadFlag } from '@edforge/abac'
import { useSearch } from '@tanstack/react-router'
import { AddSectionPage } from '../../components/school/classes/add-section/AddSectionPage'
import { ClassroomFormPage } from '../../components/classrooms/classroom-page/ClassroomFormPage'

export function SectionCreatePage() {
  const { grade, add } = useSearch({ strict: false }) as { grade?: string; add?: string }
  const oneSave = useAcadFlag('acadAddClass')
  if (add === 'section' && oneSave) return <AddSectionPage />
  return <ClassroomFormPage mode="create" grade={grade} />
}
