import { Navigate, useParams, useSearch } from '@tanstack/react-router'
import { useAcadFlag } from '@edforge/abac'
import { NotFound } from '../../components/layout/NotFound'

/** The address a health room or incident alert opens: the notes on that child's page. */
export default function NoteLinkPage() {
  const on = useAcadFlag('acadChildPage')
  const { studentId } = useSearch({ strict: false }) as { studentId?: string }
  const { noteId } = useParams({ strict: false }) as { noteId?: string }
  if (!on || !noteId || !studentId || !/^[A-Za-z0-9-]{1,64}$/.test(studentId)) return <NotFound />
  return <Navigate to={'/academics/students/$studentId' as never} params={{ studentId } as never} search={{ view: 'notes' } as never} replace />
}
