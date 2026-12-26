/**
 * One person (/people/staff/$staffId): the design 2 profile in the v2 frame,
 * the tabbed page before it. Both live until the old frame goes.
 */
import { useFeature } from '@edforge/api-client/features'
import StaffDetailPage from './detail'
import StaffProfilePage from './profile'

export default function StaffPersonPage() {
  return useFeature('v2Frame') ? <StaffProfilePage /> : <StaffDetailPage />
}
