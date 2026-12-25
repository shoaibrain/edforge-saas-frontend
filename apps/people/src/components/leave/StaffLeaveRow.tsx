/** One person's leave in a Leave list: their photo and name, the words the list gives it, and a way to their own leave. */
import type { ReactNode } from 'react'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { QueueRow } from '@edforge/ui'
import type { LeaveRow } from '../../lib/people'
import { usePush } from '../../routes/phone/push'

export function StaffLeaveRow({ row, photoUrl, sub, asked, end, small }: {
  row: LeaveRow
  /** The staff record's `photoUrl`. */
  photoUrl?: string | null
  sub: ReactNode
  asked?: ReactNode
  end?: ReactNode
  small?: boolean
}) {
  const photo = useApiImage(photoUrl ? rowPhotoPath(photoUrl) : null)
  const { href, onPress } = usePush()({ to: '/staff/$staffId', params: { staffId: row.leave.staffId }, search: { tab: 'leave' } })
  return <QueueRow small={small} face={{ id: row.leave.staffId, name: row.leave.staffName, photoUrl: photo }} title={row.leave.staffName} sub={sub} asked={asked} end={end} href={href} onSelect={onPress} />
}
