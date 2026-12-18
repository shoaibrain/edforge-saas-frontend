/** Route components for /meetings and /meetings/$ptmId/outcomes (router.tsx). */
import { useParams, useSearch } from '@tanstack/react-router'
import { MeetingsPage } from '../components/meetings/MeetingsPage'
import { OutcomesPage } from '../components/meetings/OutcomesPage'

export function MeetingsRoute() {
  const { day } = useSearch({ strict: false }) as { day?: string }
  return <MeetingsPage dayId={day} />
}

export function MeetingOutcomesRoute() {
  const { ptmId } = useParams({ strict: false }) as { ptmId: string }
  const { teacher } = useSearch({ strict: false }) as { teacher?: string }
  return <OutcomesPage ptmId={ptmId} teacher={teacher} />
}
