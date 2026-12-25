/** One person's leave in a Leave list: their photo and name, the words the list gives it, and a way to it: a request that waits opens beside the board, the rest is on their own page. */
import type { ReactNode } from 'react'
import { useSearch } from '@tanstack/react-router'
import { rowPhotoPath, useApiImage } from '@edforge/api-client/photos'
import { QueueRow } from '@edforge/ui'
import type { LeaveRow, LeaveSearch } from '../../lib/people'
import { usePush } from '../../routes/phone/push'

export function StaffLeaveRow({ row, photoUrl, sub, asked, end, small, selected = false }: {
  row: LeaveRow
  /** The staff record's `photoUrl`. */
  photoUrl?: string | null
  sub: ReactNode
  asked?: ReactNode
  end?: ReactNode
  small?: boolean
  /** Marked, as an open request is. */
  selected?: boolean
}) {
  const photo = useApiImage(photoUrl ? rowPhotoPath(photoUrl) : null)
  const search = useSearch({ strict: false }) as LeaveSearch
  const { staffId, leaveId } = row.leave
  const { href, onPress } = usePush()(row.state === 'wait' ? { to: '/leave', search: { ...search, req: leaveId } } : { to: '/staff/$staffId', params: { staffId }, search: { tab: 'leave' } })
  return <QueueRow small={small} selected={selected || (row.state === 'wait' && search.req === leaveId)} face={{ id: row.leave.staffId, name: row.leave.staffName, photoUrl: photo }} title={row.leave.staffName} sub={sub} asked={asked} end={end} href={href} onSelect={onPress} />
}
