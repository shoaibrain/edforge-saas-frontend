/**
 * Messages on the locked v2 design (place `messages`, /messages): everyone who
 * writes to you, sorted by who they are to you. The open segment and
 * conversation ride in the address, so a phone's Back returns to the list.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { Eye, SquarePen } from 'lucide-react'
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
import { useConversations, useRecipients, useSchoolMessages, useStaffInbox, type Conversation, type ReadState, type Recipient, type SchoolMessage } from '@edforge/api-client/hooks'
import { readApiError, type RoleContext } from '@edforge/api-client'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { loadNamespaces } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { useActiveSchool, useSettings } from '../../../lib/shell-context'
import { v2Role } from '../../../config/nav-v2'
import { others, partyKey, titleOf, viewerIn } from './conversation-model'
import { NotePane } from './NotePane'
import { asNote, inAppWords, newestFirst, schoolState } from './staff-inbox'
import { SchoolLine } from '../../../components/layout/SchoolLine'
import { PageTitle } from '../PageTitle'
import { NoticesView } from './NoticesView'
import { openingSegment, segmentsFor, sortIntoSegments, type MessagesPersona, type Segment } from './segments'
import { ThreadPane } from './ThreadPane'
import { readUnsent, threadKey, useUnsentChanges, type ThreadUnsent } from './unsent'
import { useAbout } from './useAbout'
import { AnswerForm } from './AnswerForm'
import { NewConversation } from './NewConversation'
import { Supervised } from './Supervised'
import { useMyParty } from './useMyParty'
import { listTime, type When } from './when'
import { WriteOffice } from './WriteOffice'
import { WriteTeacher } from './WriteTeacher'

/** Kit `.ef-pill.on-page`, at the end of the segment bar (below it on a phone). */
const supervisedPill =
  'ms-auto inline-flex h-9 flex-none items-center gap-1.5 rounded-full border-0 bg-[rgb(var(--background-secondary))] px-3.5 text-sm leading-5.5 font-medium text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_.5px_rgb(var(--separator))] phone:ms-0 touch:h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]'

export default function MessagesPage() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId) as MessagesPersona | null
  const [ready, setReady] = useState(false)
  useEffect(() => {
    void loadNamespaces('messages').then(() => setReady(true))
  }, [])
  useFramePage({ wide: true })
  const search = useRouterState({ select: (s) => s.location.search as { view?: unknown } })
  if (!schoolId || !role || !ready) return null
  // The design gate reads which view this address drew; the box must be real, not display:contents.
  const view = typeof search.view === 'string' ? search.view : null
  const unit = view === 'supervised' ? 'pending-messages-supervised' : openingSegment(role, view) === 'colleagues' ? 'pending-conversations-conversations' : 'pending-messages-segments'
  return (
    <div data-unit={unit}>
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
  const search = useRouterState({ select: (s) => s.location.search as { view?: unknown; c?: unknown; about?: unknown; to?: unknown } })
  const role = contextOf(persona)
  const staff = role === 'Staff'
  const me = useMyParty(persona)
  const own = segmentsFor(persona)
  // Every staff login reads both stores: an urgent alert can land in either, whatever the role's segments.
  const sent = useStaffInbox(schoolId, { canRead: staff })
  const system = useSchoolMessages(schoolId, { role, canRead: staff || own.includes('school') })
  const unasked = (state: ReadState) => (!own.includes('school') && (state === 'refused' || state === 'off') ? null : state)
  const staffState = staff && sent.state !== 'refused' && sent.state !== 'off' ? sent.state : null
  const systemState = unasked(system.state)
  // Roles drawn without "From the school" get it once something was sent to them, or couldn't be read.
  const added = !own.includes('school') && (system.rows.length > 0 || sent.rows.length > 0 || staffState === 'failed' || systemState === 'failed')
  const segments: readonly Segment[] = added ? [...own, 'school'] : own
  const asked = typeof search.view === 'string' ? search.view : null
  const segment = asked === 'school' && added ? 'school' : openingSegment(persona, asked)

  const when: When = { timeZone: settings.timezone, language: i18n.language, today: schoolToday(settings.timezone), yesterdayWord: t('yesterday') }
  const talks = useConversations(schoolId, { role, canRead: segments.some((s) => s !== 'school') })
  const schoolRows = newestFirst([...system.rows.map((m) => ({ ...m, title: inAppWords(m.title) })), ...sent.rows.map(asNote)])
  const school = {
    rows: schoolRows,
    state: schoolState(systemState, staffState, schoolRows.length),
    hasMore: system.hasMore || sent.hasMore,
    error: system.error ?? sent.error,
    loadMore: () => {
      if (system.hasMore) system.loadMore()
      if (sent.hasMore) sent.loadMore()
    },
    refetch: () => {
      if (staff || own.includes('school')) system.refetch()
      if (staff) sent.refetch()
    },
  }
  const sorted = sortIntoSegments(talks.rows, persona)
  // A parent sent here to write to one teacher about one child opens the conversation they already have, if any.
  const to = persona === 'parent' && typeof search.to === 'string' && typeof search.about === 'string' ? { staffId: search.to, studentId: search.about } : undefined
  const theirs = to && talks.rows.find((c) => c.kind === 'direct' && c.studentId === to.studentId && c.members.some((m) => m.party.kind === 'staff' && m.party.id === to.staffId))
  const openId = typeof search.c === 'string' ? search.c : theirs?.conversationId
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
  const conversationRows = list.filter((c) => !q || titleOf(c, viewerIn(c, me, staff), someone).toLocaleLowerCase().includes(q))
  const noteRows = notes.filter((n) => !q || n.title.toLocaleLowerCase().includes(q))
  const noteId = (n: SchoolMessage) => `${n.sendId}:${n.deliveredAt}`

  const first = shown === 'school' ? noteRows[0] && noteId(noteRows[0]) : conversationRows[0]?.conversationId
  const selected = openId ?? (phone ? undefined : first)
  const conversation = list.find((c) => c.conversationId === selected)
  const note = notes.find((n) => noteId(n) === selected)

  // A parent writing to the office: `about` holds the child, empty for the first one.
  const about = persona === 'parent' && typeof search.about === 'string' ? search.about : undefined
  // Open with nobody picked (`true`), or with the person whose face was pressed.
  const [starting, setStarting] = useState<Recipient | true | false>(false)
  // Who a new conversation can be with. No read, no button: a school that cannot list people shows none.
  const newable = staff && (shown === 'colleagues' || shown === 'families')
  const recipients = useRecipients(schoolId, { role, canRead: newable })
  const people = recipients.rows.filter((r) => r.party.kind !== 'office' && (shown === 'colleagues' ? r.party.kind === 'staff' : r.party.kind !== 'staff'))
  const startNew = newable && recipients.state === 'ready' && people.length > 0 ? () => setStarting(true) : undefined
  // Leaders and teachers reach Messages from Today, so on a phone it is a pushed page; it is in the office staff's dock.
  const pushed = staff && persona !== 'staff' && device !== 'desktop'
  const supervising = search.view === 'supervised'
  const newJob = !supervising && phone && startNew && !openId && online && read.state === 'ready' && list.length > 0 ? { [t('newConversation')]: { onPress: startNew, icon: SquarePen, phoneGlyph: true } } : undefined
  useDockPlace(
    pushed
      ? { shape: 'list', kind: 'Conversation', places: false, back: !supervising ? { label: t('today'), href: '/home' } : phone && openId ? { label: t('supervised'), href: '/messages?view=supervised' } : { label: t('title'), href: '/messages' }, jobs: newJob }
      : newJob
        ? { shape: 'list', kind: 'Conversation', jobs: newJob }
        : null,
  )
  const leads = SUPERVISORS.includes(persona)
  const writeOffice = persona === 'parent' && talks.state === 'ready' ? () => go({ view: 'office', about: '' }) : undefined

  const supervise = leads ? (
    <button type="button" className={supervisedPill} aria-label={t('supervisedName')} onClick={() => go({ view: 'supervised' })}>
      <Eye aria-hidden="true" className="h-4 w-4" />
      {t('supervised')}
    </button>
  ) : null
  const bar = segments.length > 1 || supervise ? (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {segments.length > 1 && (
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
    <div className="pb-3 pt-2 [&>button]:mt-4">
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

  if (search.view === 'form') {
    return <AnswerForm schoolId={schoolId} formId={openId} childId={typeof search.about === 'string' && search.about ? search.about : undefined} when={when} onOpen={(c, about) => go({ view: 'form', c, about })} />
  }

  if (search.view === 'notice') {
    return (
      <NoticesView schoolId={schoolId} school={activeSchool ?? { name: schoolName }} role={role} openId={openId} when={when} onOpen={(c) => go({ view: 'notice', c })} />
    )
  }
  // Supervised reads its own list, so what the reader's own conversations answer has no say in it.
  if (search.view === 'supervised') {
    if (!leads) return <NoAccess page={t('supervised')} />
    return (
      <div>
        {!phone && <PageTitle title={t('supervised')} />}
        {phone && !openId && <h1 className="ef-display m-0 pt-2 text-3xl leading-9 font-[650]">{t('supervised')}</h1>}
        {phone && !openId && (
          <div className="pb-3 [&>button]:mt-4">
            <SchoolLine />
          </div>
        )}
        <Supervised schoolId={schoolId} openId={openId} persona={persona} school={schoolName} when={when} online={online} readAt={readAt} onOpen={(c) => go({ view: 'supervised', c })} />
      </div>
    )
  }
  if (read.state === 'refused') return <NoAccess page={t('title')} />
  if (read.state === 'off' && shown === 'colleagues') {
    return whole(
      <div className="max-w-140 py-5">
        <p className="m-0 mb-1.5 text-base leading-6 text-[rgb(var(--text-primary))]">{t('off.staff.title', { school: schoolName })}</p>
        <p className="m-0 text-sm leading-5 text-[rgb(var(--text-secondary))]">{t('off.staff.body')}</p>
      </div>,
    )
  }
  if (read.state === 'off') return whole(<EmptyState size="card" title={t(`off.${shown === 'school' ? 'school' : 'talk'}.title`)} description={t(`off.${shown === 'school' ? 'school' : 'talk'}.body`)} />)
  // A staff login with no staff record at this school has no conversations of its own. Trying again changes nothing.
  const noParty = staff && shown !== 'school' && readApiError(talks.error).code === 'NO_MESSAGE_PARTY'
  if (noParty) return whole(<EmptyState size="card" title={t('noParty.title')} description={t('noParty.body')} />)
  if (read.state === 'failed' || read.state === 'missing') return whole(<ErrorState size="card" title={t(shown === 'colleagues' ? 'failedTalks' : 'failed')} onRetry={read.refetch} />)

  if (to && !openId && talks.state === 'ready') {
    return (
      <div>
        <h1 className={cn('ef-display m-0 mb-4 text-3xl leading-9 font-[650]', !phone && 'touch:text-2xl')}>{t('title')}</h1>
        <WriteTeacher key={`${to.staffId}:${to.studentId}`} schoolId={schoolId} staffId={to.staffId} studentId={to.studentId} me={me} onStarted={(c) => go({ view: 'teachers', c })} onBack={() => go({ view: 'teachers' })} />
      </div>
    )
  }
  if (!to && about !== undefined && talks.state === 'ready') {
    return (
      <div>
        <h1 className={cn('ef-display m-0 mb-4 text-3xl leading-9 font-[650]', !phone && 'touch:text-2xl')}>{t('office')}</h1>
        <WriteOffice schoolId={schoolId} conversations={talks.rows} aboutId={about} me={me} when={when} onChoose={(id) => go({ view: 'office', about: id })} onBack={() => go({ view: 'office' })} />
      </div>
    )
  }

  const loading = read.state === 'loading'
  const empty = !loading && !q && (shown === 'school' ? notes.length === 0 : list.length === 0)
  const emptyPane = (
    <ConversationEmpty
      title={t(`empty.${shown}.title`)}
      body={t(`empty.${shown}.body`)}
      near={
        shown === 'colleagues' && startNew
          ? people.slice(0, 5).map((p) => ({
              face: { id: partyKey(p.party), name: p.name, photoUrl: p.photoUrl },
              line: p.role ? t(`job.${p.role}`, { defaultValue: '' }) : '',
              label: t('messageOne', { name: p.name }),
              onPress: () => setStarting(p),
            }))
          : undefined
      }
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
          const self = viewerIn(c, me, staff)
          const title = titleOf(c, self, someone)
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
              faces={others(c, self, someone).slice(0, 2).map((p) => ({ id: `${p.party.kind}:${p.party.id}`, name: p.name }))}
              unread={c.unread}
              unreadWord={t('new')}
              open={c.conversationId === selected}
              label={[c.unread ? t('unreadRow', { title }) : title, failed && t('rowFailed')].filter(Boolean).join(', ')}
              onOpen={() => open(c.conversationId)}
            />
          )
        })

  const listTitle = t(`segment.${shown}`)
  const newAction = startNew ? { label: t('newConversation'), shortLabel: t('new'), onPress: startNew, disabled: !online } : undefined
  const listPane = loading ? (
    <ConversationListSkeleton title={listTitle} />
  ) : empty ? (
    phone ? (
      <>
        <ConversationListGhost />
        {emptyPane}
      </>
    ) : (
      <ConversationListGhost title={shown === 'colleagues' ? t('conversationsTitle') : listTitle} newAction={shown === 'colleagues' ? undefined : newAction} />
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
    <ThreadPane notice={offlineLine} key={conversation.conversationId} about={aboutOf(conversation)} schoolId={schoolId} conversation={conversation} segment={shown} role={role} me={me} staff={staff} when={when} onBack={back} />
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
          school={schoolName}
          initial={starting === true ? undefined : starting}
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
        threadTitle={conversation ? titleOf(conversation, viewerIn(conversation, me, staff), someone) : (note?.title ?? t('title'))}
      />
    </div>
  )
}
