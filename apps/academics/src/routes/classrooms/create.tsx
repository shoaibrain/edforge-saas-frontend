/**
 * Add classroom — /classrooms/create, optionally `?grade=<code>` from a grade's "Add first class".
 */
import { useSearch } from '@tanstack/react-router'
import { ClassroomFormPage } from '../../components/classrooms/classroom-page/ClassroomFormPage'

export function SectionCreatePage() {
  const { grade } = useSearch({ strict: false }) as { grade?: string }
  return <ClassroomFormPage mode="create" grade={grade} />
}
