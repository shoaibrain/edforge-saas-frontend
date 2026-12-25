/**
 * Today's absence notes and the text queue (design place `absence-notes`,
 * /academics/absence-notes; the queue is `?view=queue`). The office (admin,
 * staff) sends; leaders and teachers read the notes, a teacher their own classes.
 */
import { NoAccess, OfflineBanner, useConversationDevice } from '@edforge/ui'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { schoolToday } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useSettings } from '../../../lib/shell-context'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { v2Role } from '../../../config/nav-v2'
import { PageTitle } from '../PageTitle'
import { placeHref } from '../../../config/nav-v2'
import { SchoolLine } from '../../../components/layout/SchoolLine'
import { NotesView } from './NotesView'
import { QueueView } from './QueueView'

export default function AbsenceNotesPage() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useSettings()
  const navigate = useNavigate()
  const view = useRouterState({ select: (s) => (s.location.search as { view?: string }).view })
  useFramePage()
  // Reached from Messages: a pushed page on phone and iPad, Back and the page's one button in the dock.
  const device = useConversationDevice()
  const role = v2Role(user, schoolId)
  // Back goes to Messages once that page is served; until then, to Today.
  const messages = role ? placeHref('messages', role) : null
  useDockPlace(device === 'desktop' ? null : { shape: 'list', kind: 'Student', places: false, back: messages ? { label: 'Messages', href: messages } : { label: 'Today', href: '/home' } })
  if (!schoolId || !role) return null
  const queue = view === 'queue'
  const sends = role === 'admin' || role === 'staff'
  const reads = sends || role === 'principal' || role === 'vice-principal' || role === 'teacher'
  const title = queue ? 'Text queue' : 'Today’s absence notes'
  const go = (next: 'queue' | undefined) => void navigate({ to: '/academics/absence-notes', search: { view: next } as never })
  return (
    <>
      {/* The frame draws no title on a phone yet, so the page draws it and the school under it. */}
      {device === 'phone' ? (
        <div className="pb-3">
          <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{title}</h1>
          <SchoolLine />
        </div>
      ) : (
        <PageTitle title={title} />
      )}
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
