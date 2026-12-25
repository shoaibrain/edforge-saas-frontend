import { useAppStore } from '../../stores/app.store'
import { NoActiveChild } from '../portal-shared/NoActiveChild'
import { PortalClassPage } from '../portal-shared/PortalClassPage'
import { useParentPortal } from './ParentPortalLayout'

export default function ParentClassroomPage() {
  const { activeChild } = useParentPortal()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  if (!activeChild) return <NoActiveChild />
  return <PortalClassPage studentId={activeChild.studentId} schoolId={activeSchoolId ?? activeChild.schoolId} childName={activeChild.firstName} home="/parent-portal" />
}
