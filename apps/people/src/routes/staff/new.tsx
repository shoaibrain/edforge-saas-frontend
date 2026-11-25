/**
 * Staff Creation Wizard Page
 *
 * Route: /staff/new
 * Renders the full-page StaffWizard component.
 */

import { useNavigate } from '@tanstack/react-router'
import { StaffWizard } from '../../components/staff'
import { useActiveSchoolId } from '../../stores/app.store'

export default function StaffNewPage() {
  const navigate = useNavigate()
  const activeSchoolId = useActiveSchoolId()

  return (
    <StaffWizard
      initialSchoolId={activeSchoolId ?? undefined}
      onCancel={() => navigate({ to: '/staff' })}
      onSuccess={(staffId) => {
        navigate({ to: '/staff/$staffId', params: { staffId } })
      }}
    />
  )
}
