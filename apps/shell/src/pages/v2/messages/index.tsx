/**
 * Messages on the locked v2 design (place `messages`, /messages): everyone who
 * writes to you, sorted by who they are to you. The open segment and
 * conversation ride in the address, so a phone's Back returns to the list.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { ChevronLeft, Eye, SquarePen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  ConversationEmpty,
  ConversationList,
  ConversationListGhost,
  ConversationListSkeleton,
  ConversationRow,
  ConversationSplit,
  ConversationThreadSkeleton,
  EmptyState,
  ErrorState,
  NoAccess,
  OfflineLine,
  PAPER,
  SchoolCrest,
  brandFromSchool,
  paperColors,
  Tabs,
  cn,
  useConversationDevice,
  useOnlineStatus,
} from '@edforge/ui'
import { useSchoolBranding } from '@edforge/identity-services'
import { useDockPlace } from '@edforge/config/dock-place'
import { useConversations, useRecipients, useSchoolMessages, type Conversation, type ReadState, type SchoolMessage } from '@edforge/api-client/hooks'
import type { RoleContext } from '@edforge/api-client'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { loadNamespaces } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { useActiveSchool, useSettings } from '../../../lib/shell-context'
import { v2Role } from '../../../config/nav-v2'
import { others, titleOf } from './conversation-model'
import { NotePane } from './NotePane'
import { SchoolLine } from '../../../components/layout/SchoolLine'
import { PageTitle } from '../PageTitle'
import { NoticesView } from './NoticesView'
import { openingSegment, segmentsFor, showsSegmentControl, sortIntoSegments, type MessagesPersona, type Segment } from './segments'
import { ThreadPane } from './ThreadPane'
import { readUnsent, threadKey, useUnsentChanges, type ThreadUnsent } from './unsent'
import { useAbout } from './useAbout'
import { NewConversation } from './NewConversation'
import { Supervised } from './Supervised'
import { useMyParty } from './useMyParty'
import { listTime, type When } from './when'
import { StudentWriteOffice, WriteOffice } from './WriteOffice'

/** Staff whose dock holds Messages: for them it is a place, not a pushed page. */
const IN_DOCK: readonly string[] = ['staff', 'counselor']

export default function MessagesPage() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId) as MessagesPersona | null
  const [ready, setReady] = useState(false)
  useEffect(() => {
    void loadNamespaces('messages').then(() => setReady(true))
  }, [])
  useFramePage({ wide: true })
  if (!schoolId || !role || !ready) return null
  // The design gate reads which view this address drew; the box must be real, not display:contents.
  return (
    <div data-unit="pending-messages-segments">
      <Messages schoolId={schoolId} persona={role} />
    </div>
  )
}

const SUPERVISORS: readonly MessagesPersona[] = ['admin', 'principal', 'vice-principal']
const contextOf = (persona: MessagesPersona): RoleContext => (persona === 'parent' ? 'Parent' : persona === 'student' ? 'Student' : 'Staff')

function Messages({ schoolId, persona }: { schoolId: string; persona: MessagesPersona }) {
  const { t, i18n } = useTranslation('messages')
  const settings = useSettings()
  const activeSchool = useActiveSchool().activeSchool
  const schoolName = activeSchool?.name ?? t('theSchool')
  const branding = useSchoolBranding(schoolId).data?.branding ?? undefined
  const device = useConversationDevice()
  const phone = device === 'phone'
  const navigate = useNavigate()
  const search = useRouterState({ select: (s) => s.location.search as { view?: unknown; c?: unknown; about?: unknown } })
  const role = contextOf(persona)
  const staff = role === 'Staff'
  const me = useMyParty(persona)
  const openId = typeof search.c === 'string' ? search.c : undefined

  const when: When = { timeZone: settings.timezone, language: i18n.language, today: schoolToday(settings.timezone), yesterdayWord: t('yesterday') }
  const talks = useConversations(schoolId, { role, canRead: segmentsFor(persona).some((s) => s !== 'school') })
  const school = useSchoolMessages(schoolId, { role, canRead: segmentsFor(persona).includes('school') })
  const sorted = sortIntoSegments(talks.rows, persona)
  // A student may write to the office only while the server offers it to them.
  const isStudent = persona === 'student'
  const offered = useRecipients(schoolId, { role, canRead: isStudent })
  const officeAllowed = isStudent && offered.state === 'ready' && offered.rows.some((r) => r.party.kind === 'office')
  const officeThread = isStudent ? sorted.bySegment.office[0] : undefined
  // As the design draws it, a student starts from "Write to the office"; the tab holds the thread once there is one.
  const studentOffice = !!officeThread
  const segments = segmentsFor(persona, studentOffice)
  const segment = openingSegment(persona, typeof search.view === 'string' ? search.view : null, studentOffice)
  const unreadNotes = school.rows.filter((n) => !n.readAt).length
  const unreadOf = (s: Segment) => (s === 'school' ? unreadNotes : sorted.unread[s])

  // A linked conversation opens in whichever segment holds it.
  const linked = openId ? segments.find((s) => s !== 'school' && sorted.bySegment[s].some((c) => c.conversationId === openId)) : undefined
  const shown = linked ?? segment
  const read: { state: ReadState; refetch: () => void } = shown === 'school' ? school : talks
  const list: readonly Conversation[] = shown === 'school' ? [] : sorted.bySegment[shown]
  const notes: readonly SchoolMessage[] = shown === 'school' ? school.rows : []
  const paging = shown === 'school' ? school : talks
  const [find, setFind] = useState('')
  useUnsentChanges()
  const online = useOnlineStatus()
  const [lastOnline, setLastOnline] = useState(() => new Date())
  useEffect(() => {
    if (!online) return
    setLastOnline(new Date())
    const tick = setInterval(() => setLastOnline(new Date()), 30_000)
    return () => clearInterval(tick)
  }, [online])
  const readAt = formatSchoolTime(lastOnline, { timeZone: when.timeZone, language: when.language })
  const aboutOf = useAbout(schoolId, persona, list)

  const go = (next: { view?: string; c?: string; about?: string }) => void navigate({ to: '/messages', search: next as never, replace: false })
  const open = (c: string) => go({ view: shown, c })
  const back = () => go({ view: shown })

  const q = find.trim().toLocaleLowerCase()
  const someone = t('someone')
  const conversationRows = list.filter((c) => !q || titleOf(c, me, someone).toLocaleLowerCase().includes(q))
  const noteRows = notes.filter((n) => !q || n.title.toLocaleLowerCase().includes(q))
  const noteId = (n: SchoolMessage) => `${n.sendId}:${n.deliveredAt}`

  const first = shown === 'school' ? noteRows[0] && noteId(noteRows[0]) : conversationRows[0]?.conversationId
  const selected = openId ?? (phone ? undefined : first)
  const conversation = list.find((c) => c.conversationId === selected)
  const note = notes.find((n) => noteId(n) === selected)

  // Writing to the office: for a parent `about` holds the child, empty for the first one.
  const writing = typeof search.about === 'string' ? search.about : undefined
  const about = persona === 'parent' ? writing : undefined
  const [starting, setStarting] = useState(false)
  // Who a new conversation can be with. No read, no button: a school that cannot list people shows none.
  const newable = staff && (shown === 'colleagues' || shown === 'families')
  const recipients = useRecipients(schoolId, { role, canRead: newable })
  const people = recipients.rows.filter((r) => r.party.kind !== 'office' && (shown === 'colleagues' ? r.party.kind === 'staff' : r.party.kind !== 'staff'))
  const startNew = newable && recipients.state === 'ready' && people.length > 0 ? () => setStarting(true) : undefined
  // Most staff reach Messages from Today, so on a phone it is a pushed page: Back and New in the dock.
  const pushed = staff && device !== 'desktop' && !IN_DOCK.includes(persona)
  // Where Messages is in the dock, the places stay and New sits beside them.
  const jobs = staff && phone && startNew && !openId && online && read.state === 'ready' && list.length > 0 ? { [t('newConversation')]: { onPress: startNew, icon: SquarePen, phoneGlyph: true } } : undefined
  useDockPlace(pushed ? { shape: 'list', kind: 'Conversation', places: false, back: { label: t('today'), href: '/home' }, jobs } : jobs ? { shape: 'list', kind: 'Conversation', places: true, jobs } : null)
  const leads = SUPERVISORS.includes(persona)
  const writeOffice =
    talks.state !== 'ready'
      ? undefined
      : persona === 'parent'
        ? () => go({ view: 'office', about: '' })
        : officeAllowed
          ? () => go(officeThread ? { view: 'office', c: officeThread.conversationId } : { view: 'office', about: '' })
          : undefined

  const supervise = leads ? (
    <Button variant="plain" onClick={() => go({ view: 'supervised' })}>
      <Eye aria-hidden="true" />
      {t('supervised')}
    </Button>
  ) : null
  const bar = showsSegmentControl(persona) || supervise ? (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {showsSegmentControl(persona) && (
      <Tabs
        // The design's segments are 32px high here.
        variant="segmented"
        className={cn('[&_button]:!h-8', phone && 'flex w-full [&>button]:min-w-0 [&>button]:flex-1')}
        tabs={segments.map((s) => ({ id: s, label: (
          <>
            {t(`segment.${s}`)}
            {unreadOf(s) > 0 && <span className="ml-1.5 tabular-nums">{unreadOf(s)}</span>}
          </>
        ), ariaLabel: unreadOf(s) ? t('segmentUnread', { segment: t(`segment.${s}`), count: unreadOf(s) }) : undefined }))}
        value={shown}
        onChange={(s) => {
          setFind('')
          go({ view: s })
        }}
        aria-label={t('segmentsLabel')}
      />
      )}
      {supervise}
    </div>
  ) : undefined

  const brand = brandFromSchool({ ...(activeSchool ?? { name: schoolName }), branding }, PAPER.ink)
  const schoolFace = { id: 'school', name: schoolName, node: <SchoolCrest brand={brand} colors={paperColors(brand)} size={32} label="" /> }

  // The frame draws no title on a phone yet, so the page draws the title and the school under it.
  const head = phone ? (
    <div className="pb-3">
      <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">{t('title')}</h1>
      <SchoolLine />
    </div>
  ) : (
    <PageTitle title={t('title')} />
  )
  const whole = (body: React.ReactNode) => (
    <div>
      {head}
      {bar}
      {body}
    </div>
  )

  if (search.view === 'notice') {
    return (
      <NoticesView schoolId={schoolId} school={activeSchool ?? { name: schoolName }} role={role} openId={openId} when={when} onOpen={(c) => go({ view: 'notice', c })} />
    )
  }
  if (read.state === 'refused') return <NoAccess page={t('title')} />
  if (read.state === 'off') return whole(<EmptyState size="card" title={t(`off.${shown === 'school' ? 'school' : 'talk'}.title`)} description={t(`off.${shown === 'school' ? 'school' : 'talk'}.body`)} />)
  if (read.state === 'failed' || read.state === 'missing') return whole(<ErrorState size="card" title={t('failed')} onRetry={read.refetch} />)

  if (search.view === 'supervised') {
    const title = <h1 className={cn('ef-display m-0 mb-4 text-3xl leading-9 font-[650]', !phone && 'touch:text-2xl')}>{t('supervised')}</h1>
    if (!leads) return <NoAccess page={t('supervised')} />
    return (
      <div>
        {!(phone && openId) && title}
        {!phone && (
          <Button variant="plain" className="mb-2" onClick={() => go({})}>
            <ChevronLeft aria-hidden="true" />
            {t('title')}
          </Button>
        )}
        <Supervised schoolId={schoolId} openId={openId} when={when} onOpen={(c) => go({ view: 'supervised', c })} />
      </div>
    )
  }
  if (about !== undefined && talks.state === 'ready') {
    return (
      <div>
        <h1 className={cn('ef-display m-0 mb-4 text-3xl leading-9 font-[650]', !phone && 'touch:text-2xl')}>{t('office')}</h1>
        <WriteOffice schoolId={schoolId} conversations={talks.rows} aboutId={about} me={me} when={when} onChoose={(id) => go({ view: 'office', about: id })} onBack={() => go({ view: 'office' })} />
      </div>
    )
  }

  if (officeAllowed && writing !== undefined && !officeThread && talks.state === 'ready') {
    return (
      <div>
        <h1 className={cn('ef-display m-0 mb-4 text-3xl leading-9 font-[650]', !phone && 'touch:text-2xl')}>{t('office')}</h1>
        <StudentWriteOffice schoolId={schoolId} me={me} onBack={() => go({})} />
      </div>
    )
  }

  const loading = read.state === 'loading'
  const empty = !loading && !q && (shown === 'school' ? notes.length === 0 : list.length === 0)
  const emptyPane = (
    <ConversationEmpty
      title={t(`empty.${shown}.title`)}
      body={t(`empty.${shown}.body`)}
      action={shown === 'office' && writeOffice ? { label: t('writeOffice'), onPress: writeOffice } : shown === 'colleagues' && startNew ? { label: t('newConversation'), onPress: startNew } : undefined}
    />
  )
  // Offline, the figures are from the last moment there was a connection.
  const offlineLine = online ? undefined : (
    <div className={cn('py-2 [&>p]:m-0', phone ? 'px-1' : 'px-4.5')}>
      <OfflineLine asOf={readAt} offline savesHere={false} note={t('offlineNote')} />
    </div>
  )
  const unreadCount = shown === 'school' ? unreadNotes : list.filter((c) => c.unread > 0).length
  const summary = [unreadCount === 0 ? t('allRead') : null, t('asOf', { time: readAt })].filter(Boolean).join(' · ')

  const rows =
    shown === 'school'
      ? noteRows.map((n) => (
          <ConversationRow
            key={noteId(n)}
            title={n.title}
            at={listTime(n.deliveredAt, when)}
            preview={n.body}
            faces={[n.studentId && n.studentFirstName ? { id: n.studentId, name: n.studentFirstName } : schoolFace]}
            unread={n.readAt ? 0 : 1}
            unreadWord={t('new')}
            open={noteId(n) === selected}
            label={n.readAt ? n.title : t('unreadRow', { title: n.title })}
            onOpen={() => open(noteId(n))}
          />
        ))
      : conversationRows.map((c) => {
          const title = titleOf(c, me, someone)
          const unsent = readUnsent<ThreadUnsent>(threadKey(schoolId, role, me, c.conversationId))
          const failed = unsent?.outbox.some((o) => o.status === 'failed')
          const draft = unsent?.draft.trim()
          return (
            <ConversationRow
              key={c.conversationId}
              title={title}
              at={listTime(c.lastMessageAt, when)}
              sub={aboutOf(c)}
              preview={failed ? t('rowFailed') : draft && c.conversationId !== selected ? t('rowDraft', { text: draft }) : c.lastMessagePreview}
              faces={others(c, me, someone).slice(0, 2).map((p) => ({ id: `${p.party.kind}:${p.party.id}`, name: p.name }))}
              unread={c.unread}
              unreadWord={t('new')}
              open={c.conversationId === selected}
              label={[c.unread ? t('unreadRow', { title }) : title, failed && t('rowFailed')].filter(Boolean).join(', ')}
              onOpen={() => open(c.conversationId)}
            />
          )
        })

  const listTitle = t(`segment.${shown}`)
  const newAction = startNew ? { label: t('newConversation'), shortLabel: t('new'), onPress: startNew } : undefined
  const listPane = loading ? (
    <ConversationListSkeleton title={listTitle} />
  ) : empty ? (
    phone ? (
      <>
        <ConversationListGhost />
        {emptyPane}
      </>
    ) : (
      <ConversationListGhost title={listTitle} newAction={newAction} />
    )
  ) : (
    <ConversationList
      title={t(`segment.${shown}`)}
      label={t(`segment.${shown}`)}
      summary={summary}
      newAction={newAction}
      find={paging.hasMore || list.length + notes.length > 20 ? { label: t('find'), value: find, onChange: setFind } : undefined}
      more={paging.hasMore ? { label: t('older'), onPress: paging.loadMore } : undefined}
    >
      {rows}
    </ConversationList>
  )

  const thread = loading ? (
    <ConversationThreadSkeleton />
  ) : empty ? (
    emptyPane
  ) : note ? (
    <NotePane schoolId={schoolId} note={note} role={role} at={listTime(note.deliveredAt, when)} school={schoolName} onBack={back} onWriteOffice={writeOffice} />
  ) : conversation ? (
    <ThreadPane notice={offlineLine} key={conversation.conversationId} about={aboutOf(conversation)} schoolId={schoolId} conversation={isStudent && shown === 'office' && !officeAllowed && offered.state !== 'loading' ? { ...conversation, readOnly: true } : conversation} segment={shown} role={role} me={me} staff={staff} when={when} onBack={back} />
  ) : openId ? (
    <div>
      <ErrorState size="card" title={t('notHere')} />
      <Button variant="plain" className="mt-2" onClick={back}>
        {t('back')}
      </Button>
    </div>
  ) : null

  const threadOpen = !!openId && !empty
  return (
    // A page that says it is offline itself, or draws what the design draws, gets no banner from the frame.
    <div data-page-offline={online ? undefined : ''}>
      {!(phone && threadOpen) && head}
      {phone && !threadOpen && offlineLine}
      {starting && (
        <NewConversation
          schoolId={schoolId}
          me={me}
          people={people}
          groups={shown === 'colleagues'}
          onClose={() => setStarting(false)}
          onStarted={(c) => {
            setStarting(false)
            go({ view: shown, c })
          }}
        />
      )}
      <ConversationSplit
        segments={bar}
        list={listPane}
        thread={thread}
        threadOpen={threadOpen}
        threadTitle={conversation ? titleOf(conversation, me, someone) : (note?.title ?? t('title'))}
      />
    </div>
  )
}
