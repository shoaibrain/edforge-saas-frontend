/** People › Add staff (/people/staff/new): the drawn page where its flag is on, else the older form. */
import { useAcadFlag } from '@edforge/abac'
import { AddStaffPage } from '../../components/add-staff/AddStaffPage'
import { StaffFormPage } from '../../components/add-staff/StaffFormPage'

export default function StaffNewPage() {
  return useAcadFlag('peopleAddStaffDrawn') ? <AddStaffPage /> : <StaffFormPage mode="create" />
}
