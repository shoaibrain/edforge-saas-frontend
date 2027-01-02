/**
 * Today's absence notes and the text queue (design place `absence-notes`,
 * /academics/absence-notes; the queue is `?view=queue`). The office (admin,
 * staff) sends; leaders and teachers read, a teacher their own classes only.
 */
import { useLayoutEffect, useState } from 'react'
import { useConversationDevice } from '@edforge/ui'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import type { AppPath } from '@edforge/config/back'
import { schoolToday } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { useSettings } from '../../../lib/shell-context'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { placeHref, v2Role } from '../../../config/nav-v2'
import { PageTitle } from '../PageTitle'
import { SchoolLine } from '../../../components/layout/SchoolLine'
import { NOTES_REFUSED, Refused } from './Refused'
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
  const back: { label: string; href: AppPath } = messages ? { label: 'Messages', href: '/messages' } : { label: 'Today', href: '/home' }
  // A refusal is not a pushed page: it keeps the frame's own places, as drawn.
  const [refused, setRefused] = useState(false)
  useDockPlace(device === 'desktop' || refused ? null : { shape: 'list', kind: 'Student', places: false, back })
  // Pushed on the phone: the page draws its own title, the dock holds the way back.
  const phone = device === 'phone'
  useLayoutEffect(() => {
    if (!phone || refused) return
    return publishPhoneChrome({ chrome: 'pushed', title: 'Today’s absence notes', hideTabBar: false, pageBack: { label: back.label, onPress: () => void navigate({ to: back.href as string }) } }).release
  }, [phone, refused, navigate, back.label, back.href])
  if (!schoolId || !role) return null
  const queue = view === 'queue'
  const sends = role === 'admin' || role === 'staff'
  // Writing and approving the school's note is the leaders' (the server's students:edit), not the office staff's.
  const writes = role === 'admin' || role === 'principal' || role === 'vice-principal'
  const reads = sends || role === 'principal' || role === 'vice-principal' || role === 'teacher'
  const title = queue ? 'Text queue' : 'Today’s absence notes'
  const go = (next: 'queue' | undefined) => void navigate({ to: '/academics/absence-notes', search: { view: next } as never })
  return (
    <>
      {/* The frame draws no title on a phone yet, so the page draws it and the school under it. */}
      {device === 'phone' ? (
        <div className="pb-3 pt-2 [&>button]:mt-4">
          <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{title}</h1>
          <SchoolLine />
        </div>
      ) : (
        <PageTitle title={title} />
      )}
      {!reads ? (
        <Refused {...NOTES_REFUSED} />
      ) : queue ? (
        <QueueView schoolId={schoolId} date={schoolToday(settings.timezone)} sends={sends} onSendNotes={() => go(undefined)} />
      ) : (
        <NotesView key={schoolId} back={back} schoolId={schoolId} date={schoolToday(settings.timezone)} sends={sends} writes={writes} mine={role === 'teacher'} onOpenQueue={() => go('queue')} onRefused={setRefused} />
      )}
    </>
  )
}
