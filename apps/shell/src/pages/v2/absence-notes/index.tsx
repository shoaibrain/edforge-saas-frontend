/**
 * Today's absence notes and the text queue (design place `absence-notes`,
 * /academics/absence-notes; the queue is `?view=queue`). The office (admin,
 * staff) sends; leaders and teachers read the notes, a teacher their own classes.
 */
import { NoAccess, OfflineBanner } from '@edforge/ui'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { schoolToday } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useSettings } from '../../../lib/shell-context'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { v2Role } from '../../../config/nav-v2'
import { PageTitle } from '../PageTitle'
import { NotesView } from './NotesView'
import { QueueView } from './QueueView'

export default function AbsenceNotesPage() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useSettings()
  const navigate = useNavigate()
  const view = useRouterState({ select: (s) => (s.location.search as { view?: string }).view })
  useFramePage()
  const role = v2Role(user, schoolId)
  if (!schoolId || !role) return null
  const queue = view === 'queue'
  const sends = role === 'admin' || role === 'staff'
  const reads = sends || role === 'principal' || role === 'vice-principal' || role === 'teacher'
  const go = (next: 'queue' | undefined) => void navigate({ to: '/academics/absence-notes', search: { view: next } as never })
  return (
    <>
      <PageTitle title={queue ? 'Text queue' : 'Today’s absence notes'} />
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {!reads ? (
        <NoAccess title="You can’t open absence notes" who="The school office sends them each morning, and leaders and teachers can read them." />
      ) : queue ? (
        <QueueView schoolId={schoolId} sends={sends} onSendNotes={() => go(undefined)} />
      ) : (
        <NotesView key={schoolId} schoolId={schoolId} date={schoolToday(settings.timezone)} sends={sends} mine={role === 'teacher'} onOpenQueue={() => go('queue')} />
      )}
    </>
  )
}
