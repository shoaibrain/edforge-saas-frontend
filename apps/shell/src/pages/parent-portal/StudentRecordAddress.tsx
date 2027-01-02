import { lazy, Suspense, type ReactNode } from 'react'
import { useParams } from '@tanstack/react-router'
import { useAcadFlag, usePermission } from '@edforge/abac'
import { LoadingScreen } from '../../components/layout/LoadingScreen'
import { useIsParent } from '../../hooks/useParentChildren'

const ParentChildPage = lazy(() => import('./ParentChildPage'))
const ONE_STUDENT = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/**
 * /academics/students/$studentId: a parent who is not school staff gets their child's page where it
 * is on. Every other reader gets `children`, the page this address always opened.
 */
export function StudentRecordAddress({ children }: { children: ReactNode }) {
  const { studentId = '' } = useParams({ strict: false }) as { studentId?: string }
  const staff = usePermission('view', 'staff')
  const on = useAcadFlag('acadChildPage')
  const parent = useIsParent()
  if (staff || !on || !parent || !ONE_STUDENT.test(studentId)) return <>{children}</>
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ParentChildPage />
    </Suspense>
  )
}
