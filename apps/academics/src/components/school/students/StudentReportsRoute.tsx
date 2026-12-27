import { usePersonas } from '@edforge/abac'
import { ScreenNoAccess } from '../../common/ScreenNoAccess'
import { useActiveSchoolId } from '../../../stores/app.store'
import { StudentReportsPage } from './StudentReportsPage'

export function StudentReportsRoute() {
  const personas = usePersonas(undefined, useActiveSchoolId())
  if (!personas.some((p) => p === 'admin' || p === 'principal')) return <ScreenNoAccess screen="reports" />
  return <StudentReportsPage />
}
