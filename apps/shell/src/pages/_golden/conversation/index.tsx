/**
 * Conversation golden page (S1-layouts): the Conversation kit as the locked
 * `pending-conversations-conversations` frame draws it, Claire Greene's
 * Colleagues segment at Alder Ridge School on Wed Feb 10, 2027 at 10:48 AM.
 * The design gate calibrates the Conversation layout on this page. `?state=`
 * picks the frame: default, thread, sending, failed, empty, loading, error, big.
 */
import { useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import {
  ConversationComposer,
  ConversationEmpty,
  ConversationList,
  ConversationListGhost,
  ConversationListSkeleton,
  ConversationRow,
  ConversationSplit,
  ConversationThread,
  ConversationThreadSkeleton,
  ErrorState,
  cn,
  FilterTabs,
  useConversationDevice,
} from '@edforge/ui'
import { CONVERSATION_STATES, MEMBERS, PEOPLE, ROWS, bigRows, threadDays, type ConversationState } from './thread'

function readState(search: Record<string, unknown>): ConversationState {
  const s = search.state
  return CONVERSATION_STATES.includes(s as ConversationState) ? (s as ConversationState) : 'default'
}

const SEGMENTS = [
  { key: 'families', label: 'Families', count: 1 },
  { key: 'colleagues', label: 'Colleagues', count: 1 },
  { key: 'school', label: 'School', count: 2 },
]

const NEAR = [
  { face: PEOPLE.ryan, line: 'Science' },
  { face: PEOPLE.dominic, line: 'Computer' },
  { face: PEOPLE.rebecca, line: 'Science' },
  { face: PEOPLE.jasmine, line: 'Spanish' },
  { face: PEOPLE.daniel, line: 'Vice principal' },
]

export default function ConversationGolden() {
  const state = useRouterState({ select: (s) => readState(s.location.search as Record<string, unknown>) })
  const device = useConversationDevice()
  const phone = device === 'phone'
  const [segment, setSegment] = useState('colleagues')
  const [open, setOpen] = useState<string | null>(state === 'thread' || state === 'sending' || state === 'failed' ? 'g11' : null)
  const [draft, setDraft] = useState(state === 'thread' ? 'Thank you, that helps.' : '')
  const [replying, setReplying] = useState(state === 'thread')
  const big = state === 'big'
  const [find, setFind] = useState('')
  const quiet = state === 'empty'
  const openId = phone ? open : (open ?? 'g11')

  const segments = (
    <div className="mb-4">
      <FilterTabs
        tabs={SEGMENTS.map((s) => (quiet ? { key: s.key, label: s.label } : s))}
        activeTab={segment}
        onTabChange={setSegment}
        aria-label="Who the messages are from"
      />
    </div>
  )

  // `touch:` is emitted after `phone:`, so the phone's 16px margin and 30px title are picked here.
  const pad = phone ? 'px-4 pt-2' : 'px-8 pt-2 touch:px-6'
  const head = <h1 className={cn('ef-display m-0 mb-4 text-3xl leading-9 font-[650]', !phone && 'touch:text-2xl')}>Messages</h1>

  if (state === 'error') {
    return (
      <div className={pad}>
        {head}
        {segments}
        <ErrorState size="card" title="Couldn't load conversations" onRetry={() => undefined} />
      </div>
    )
  }

  const emptyPane = (
    <ConversationEmpty
      title="Talk to colleagues here"
      body="Message one colleague, or start a group for a grade, a committee or a day. Everyone sees who has read what."
      near={NEAR.map((n) => ({ ...n, label: `Message ${n.face.name}`, onPress: () => undefined }))}
      action={phone ? undefined : { label: 'New conversation', onPress: () => undefined }}
    />
  )
  const rows = big ? [...ROWS, ...bigRows()] : ROWS
  const list =
    state === 'loading' ? (
      <ConversationListSkeleton />
    ) : quiet ? (
      phone ? (
        <>
          <ConversationListGhost />
          {emptyPane}
        </>
      ) : (
        <ConversationListGhost />
      )
    ) : (
      <ConversationList
        title="Colleagues"
        newAction={{ label: 'New conversation', shortLabel: 'New', onPress: () => undefined }}
        summary="2 unread in one conversation · As of 10:48 AM"
        find={big ? { label: 'Find a conversation or colleague', value: find, onChange: setFind } : undefined}
        more={big ? { label: 'Older conversations', onPress: () => undefined } : undefined}
      >
        {rows.map((r) => (
          <ConversationRow
            key={r.id}
            title={r.title}
            at={r.at}
            preview={r.preview}
            faces={r.faces}
            unread={r.unread}
            open={r.id === openId}
            label={r.unread ? `${r.title}, ${r.unread} unread` : r.title}
            onOpen={() => setOpen(r.id)}
          />
        ))}
      </ConversationList>
    )

  const thread =
    state === 'loading' ? (
      <ConversationThreadSkeleton />
    ) : quiet ? (
      emptyPane
    ) : (
      <ConversationThread
        title="Grade 11 teachers"
        sub="6 people · Daniel, Ryan, Dominic, Rebecca, Jasmine and you"
        members={MEMBERS}
        start="Daniel Okafor started this group on Jan 23. Messages are kept for 400 days."
        earlier={big ? { label: 'Earlier messages', onPress: () => undefined } : undefined}
        days={threadDays(state)}
        openAt={big ? 'top' : 'latest'}
        onReply={() => setReplying(true)}
        onRetry={() => undefined}
        foot={
          <ConversationComposer
            to="Grade 11 teachers"
            value={draft}
            onChange={setDraft}
            onSend={() => setDraft('')}
            replying={replying ? { name: 'Daniel', text: 'Booked. The office has it on the room list.', onStop: () => setReplying(false) } : undefined}
            back={{ label: 'Back', onPress: () => setOpen(null) }}
          />
        }
      />
    )

  return (
    <div className={pad}>
      {!(phone && open) && head}
      <ConversationSplit segments={segments} list={list} thread={thread} threadOpen={!!open} threadTitle="Grade 11 teachers" />
    </div>
  )
}
