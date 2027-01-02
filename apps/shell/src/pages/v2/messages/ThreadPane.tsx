/** The open conversation: the transcript, who has read up to where, and the message box. */
import { useEffect, useState, useRef } from 'react'
import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ConversationComposer, ConversationThread, ConversationThreadSkeleton, ErrorState, useConversationDevice, useOnlineStatus, type ConversationDay, type ConversationFace, type ConversationMessage } from '@edforge/ui'
import { useFeature } from '@edforge/api-client/features'
import { useConversationMessages, useMarkConversationRead, useRecipients, useSendMessage, type Conversation, type ConversationPage } from '@edforge/api-client/hooks'
import type { RoleContext } from '@edforge/api-client'
import { formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { mergeMessages, myReadSeq, others, partyKey, quoteOf, readMarks, titleOf, transcriptDays, viewerIn } from './conversation-model'
import { ACCEPTS, FileTray, MOST_FILES, ThreadFile, useDraftFiles } from './Files'
import { senderOf } from './sender'
import { NOTHING_UNSENT, threadKey, useUnsent, type DraftFile, type Outgoing } from './unsent'
import { canReply, type Segment } from './segments'
import { dayDate, type When } from './when'

type Line = ConversationPage['items'][number]

export interface ThreadPaneProps {
  /** The school's name, for what it does not take. */
  school?: string
  /** The offline line, under the head. */
  notice?: React.ReactNode
  /** Whom the message box says you are writing to, where the title's first word won't do. */
  composerTo?: string
  /** Whom a family conversation is about. */
  about?: string
  /** Set when the thread is a page of its own and the office is answering: the child in full. */
  aboutFull?: { line: string; face: { id: string; name: string } }
  pageTitle?: boolean
  /** The school's crest, under which office replies go out. */
  officeFace?: ConversationFace
  schoolId: string
  conversation: Conversation
  segment: Segment
  role: RoleContext
  me: string
  staff: boolean
  when: When
  onBack: () => void
}

/** Why Send is waiting, or why no more can be added. */
const whyHeld = (files: DraftFile[], online: boolean) => {
  if (files.some((f) => f.status === 'rejected' || f.status === 'wrongType' || f.status === 'tooBig')) return 'files.whyRejected'
  if (files.some((f) => f.status === 'waiting') && !online) return 'files.whyOffline'
  if (files.some((f) => f.status === 'uploading' || f.status === 'waiting')) return 'files.whyUploading'
  if (files.some((f) => f.status === 'checking')) return 'files.whyChecking'
  if (files.length >= MOST_FILES) return 'files.whyFull'
  return undefined
}


export function ThreadPane({ school, officeFace, composerTo, notice, about: aboutLine, aboutFull, pageTitle, schoolId, conversation, segment, role, me, staff, when, onBack }: ThreadPaneProps) {
  const { t } = useTranslation('messages')
  const online = useOnlineStatus()
  const phone = useConversationDevice() === 'phone'
  const id = conversation.conversationId
  // In an office thread a staff member speaks as the office.
  const asOffice = staff && conversation.members.some((m) => m.party.kind === 'office')
  const myStaffId = me.startsWith('staff:') ? me.slice('staff:'.length) : ''
  const self = viewerIn(conversation, me, staff)
  // Names for the colleagues who answered for the office: they are not members of the thread.
  const directColleague = staff && conversation.kind === 'direct' ? others(conversation, self, '')[0]?.party : undefined
  const colleagues = useRecipients(schoolId, { role, canRead: asOffice || directColleague?.kind === 'staff' })
  const [before, setBefore] = useState<number | undefined>(undefined)
  const [kept, setKept] = useState<Line[]>([])
  const latest = useConversationMessages(schoolId, id, { role })
  const older = useConversationMessages(schoolId, before ? id : null, { role, before })
  const send = useSendMessage(schoolId, id, role)
  const markRead = useMarkConversationRead(schoolId, id, role)
  const [{ draft, replyTo, outbox, files }, setUnsent] = useUnsent(threadKey(schoolId, role, me, id), NOTHING_UNSENT)
  const setDraft = (text: string) => setUnsent((now) => ({ ...now, draft: text }))
  const setReplyTo = (line: Line | null) => setUnsent((now) => ({ ...now, replyTo: line }))
  const setOutbox = (change: (all: Outgoing[]) => Outgoing[]) => setUnsent((now) => ({ ...now, outbox: change(now.outbox) }))

  const filesOn = useFeature('acadMessageAttachments')
  const [filesOff, setFilesOff] = useState(false)
  const setFiles = (change: (all: DraftFile[]) => DraftFile[]) => setUnsent((now) => ({ ...now, files: change(now.files) }))
  const firstNew = useRef<number | null>(null)
  const attaching = useDraftFiles({ files, change: setFiles, schoolId, conversationId: id, role, online, onOff: () => setFilesOff(true) })

  useEffect(() => {
    if (older.data) setKept((have) => mergeMessages([have, older.data!.items]))
  }, [older.data])

  const items = mergeMessages([kept, latest.data?.items ?? []])
  const newest = items.at(-1)?.seq ?? 0
  const readTo = latest.data ? myReadSeq(latest.data.reads, self) : 0
  const unread = conversation.unread > 0 || (self !== '' && newest > readTo)
  const mark = markRead.mutate
  useEffect(() => {
    if (latest.data && newest > 0 && unread) mark(newest)
    // Once per newest message: a failed mark is tried again when the next one arrives.
  }, [latest.data, newest, unread, mark])

  const someone = t('someone')
  const people = others(conversation, self, someone)
  const title = titleOf(conversation, self, someone)

  // Where the reader had got to when the thread opened. Reading it marks it read, so the line is kept.
  if (firstNew.current === null && latest.data && self !== '') {
    const theirs = items.filter((m) => partyKey(m.sender) !== me && m.sentBy?.id !== myStaffId)
    firstNew.current = conversation.unread > 0 ? (theirs.at(-conversation.unread)?.seq ?? 0) : 0
  }

  if (latest.state === 'loading') return <ConversationThreadSkeleton />
  if (latest.state !== 'ready') {
    return <ErrorState size="card" title={t('threadFailed')} onRetry={latest.refetch} />
  }

  const marks = readMarks(latest.data!.reads, people, self)
  const bySeq = new Map(items.map((m) => [m.seq, m]))
  const staffName = (staffId: string) => colleagues.rows.find((r) => r.party.kind === 'staff' && r.party.id === staffId)?.name
  // A family only ever sees the office: the writer is read and shown for staff alone. A phone's
  // conversation page is drawn with the office's name over each reply and who wrote beside it; beside
  // the list (iPad and computer) the writer's own name stands "for the office".
  const officeReply = (m: Line) => asOffice && m.sender.kind === 'office'
  const asSchool = asOffice && phone
  const nameOf = (m: Line): { name: string; forOffice?: boolean; writtenBy?: string } => {
    const mineReply = officeReply(m) && m.sentBy?.id === myStaffId
    const sender = senderOf(m, conversation.members, staff, { office: t('office'), someone }, staffName)
    if (!officeReply(m)) return { name: sender.name }
    if (asSchool) return { name: t('office'), writtenBy: mineReply ? t('writtenByYou') : sender.writtenBy && t('writtenBy', { name: sender.writtenBy.split(' ')[0] }) }
    if (mineReply) return { name: t('you'), forOffice: true }
    return sender.writtenBy ? { name: sender.writtenBy, forOffice: true } : { name: sender.name }
  }
  // By writer for office staff, so two colleagues' replies are never run together under one name.
  const faceOf = (m: Line) => ({ id: partyKey(asOffice && m.sentBy ? m.sentBy : m.sender), name: nameOf(m).name, node: asSchool && officeReply(m) ? officeFace?.node : undefined })
  const lineOf = (m: Line): ConversationMessage => {
    const sender = nameOf(m)
    const quoted = m.replyToSeq === undefined ? undefined : bySeq.get(m.replyToSeq)
    const read = marks.at.get(m.seq)
    const mine = officeReply(m) ? m.sentBy?.id === myStaffId : partyKey(m.sender) === me
    return {
      id: String(m.seq),
      from: faceOf(m),
      // A phone's office page draws every office reply on the school's side, my own too.
      mine: asSchool && officeReply(m) ? false : mine,
      at: sender.forOffice || sender.writtenBy ? (
        <>
          {sender.forOffice && <span className="mr-2">{t('forOffice')}</span>}
          {formatSchoolTime(m.sentAt, { timeZone: when.timeZone, language: when.language })}
          {sender.writtenBy && <span className="ml-2">{sender.writtenBy}</span>}
        </>
      ) : (
        formatSchoolTime(m.sentAt, { timeZone: when.timeZone, language: when.language })
      ),
      text: m.text,
      isNew: firstNew.current && m.seq >= firstNew.current && !mine ? t('new') : undefined,
      // A file already sent stays readable when the school stops taking new ones.
      files: m.attachments?.length
        ? m.attachments.map((a) => <ThreadFile key={a.attachmentId} attachment={a} schoolId={schoolId} conversationId={id} role={role} sender={mine ? undefined : sender.name.split(' ')[0]} />)
        : undefined,
      replyTo: quoted && { name: partyKey(quoted.sender) === me ? t('you') : nameOf(quoted).name, text: quoteOf(quoted.text) },
      readBy: marks.allRead === m.seq ? undefined : read?.map((p) => ({ id: partyKey(p.party), name: p.name })),
      readByEveryone: marks.allRead === m.seq,
    }
  }

  const days: ConversationDay[] = transcriptDays(items, when.timeZone).map((d) => ({
    id: d.day,
    lead: d.day === when.today ? t('today') : formatSchoolDate(d.day, 'weekday', { language: when.language, timeZone: when.timeZone }).split(',')[0]!,
    date: dayDate(d.day, when),
    messages: d.messages.map(lineOf),
  }))
  if (outbox.length) {
    const sending: ConversationMessage[] = outbox.map((o) => ({
      id: o.clientMessageId,
      from: asSchool ? { id: me, name: t('office'), node: officeFace?.node } : { id: me, name: t('you') },
      mine: !asSchool,
      at: '',
      text: o.text,
      status: o.status === 'failed' ? 'failed' : undefined,
    }))
    const last = days.at(-1)
    if (last?.id === when.today) days[days.length - 1] = { ...last, messages: [...last.messages, ...sending] }
    else days.push({ id: when.today, lead: t('today'), date: dayDate(when.today, when), messages: sending })
  }

  const post = (o: Outgoing) => {
    setOutbox((all) => [...all.filter((x) => x.clientMessageId !== o.clientMessageId), { ...o, status: 'sending' }])
    // Not `mutate`: its callbacks are dropped when the pane closes, and the failure must still be kept.
    send.mutateAsync({ text: o.text, clientMessageId: o.clientMessageId, ...(o.replyToSeq === undefined ? {} : { replyToSeq: o.replyToSeq }), ...(o.attachmentIds ? { attachmentIds: o.attachmentIds } : {}) }).then(
      () => setOutbox((all) => all.filter((x) => x.clientMessageId !== o.clientMessageId)),
      () => setOutbox((all) => all.map((x) => (x.clientMessageId === o.clientMessageId ? { ...x, status: 'failed' } : x))),
    )
  }

  const writable = canReply(segment, conversation)
  // Sent to office staff only. Read off either answer; the published type may not carry it yet.
  const restricted = [conversation, latest.data!].some((from) => (from as { guardianContactRestricted?: boolean }).guardianContactRestricted === true)
  const nextBefore = before && older.data ? older.data.nextBefore : latest.data!.nextBefore
  const about = people[0]
  const job = directColleague?.kind === 'staff' ? colleagues.rows.find((r) => r.party.kind === 'staff' && r.party.id === directColleague.id)?.role : undefined
  // Said only of colleagues, and only while the first message is still there to say who started it.
  const first = items[0]
  const started =
    staff && !nextBefore && first?.seq === 1 && conversation.members.every((m) => m.party.kind === 'staff')
      ? t(conversation.kind === 'group' ? 'startedGroup' : 'startedTalk', {
          name: partyKey(first.sender) === me ? t('you') : nameOf(first).name,
          date: formatSchoolDate(schoolToday(when.timeZone, new Date(conversation.createdAt)), 'monthDay', { language: when.language, timeZone: when.timeZone }),
        })
      : asSchool && !nextBefore && first?.seq === 1 && first.sender.kind !== 'office'
        ? t('startedOffice', {
            name: nameOf(first).name,
            date: formatSchoolDate(schoolToday(when.timeZone, new Date(conversation.createdAt)), 'monthDay', { language: when.language, timeZone: when.timeZone }),
          })
        : undefined
  const noNewFiles = !filesOn && items.some((m) => m.attachments?.length) ? (
    <p className="m-0 flex items-start gap-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
      <Info aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
      <span>{t('files.offAt', { school: school ?? t('theSchool') })}</span>
    </p>
  ) : undefined
  const line = notice || noNewFiles ? <>{notice}{noNewFiles}</> : undefined

  return (
    <ConversationThread
      newFrom={firstNew.current ? { id: String(firstNew.current), label: t('newSince') } : undefined}
      title={title}
      notice={
        role === 'Parent' && segment === 'office' ? (
          <>
            {line}
            <p className="m-0 px-4.5 py-2 text-sm text-[rgb(var(--text-secondary))]">{t('whoReads')}</p>
          </>
        ) : (
          line
        )
      }
      sub={conversation.kind === 'group' ? t('groupSub', { count: conversation.members.length, names: people.map((p) => p.name.split(' ')[0]).join(', ') }) : aboutFull?.line ?? aboutLine ?? (job ? t(`job.${job}`, { defaultValue: '' }) || undefined : undefined)}
      start={started}
      subFace={aboutFull?.face}
      pageTitle={pageTitle}
      members={conversation.kind === 'group' ? people.map((p) => ({ id: partyKey(p.party), name: p.name })) : undefined}
      direct={conversation.kind === 'direct' && about ? { id: partyKey(about.party), name: about.name } : undefined}
      earlier={nextBefore ? { label: t('earlier'), onPress: () => setBefore(nextBefore) } : undefined}
      days={days}
      onReply={writable ? (line) => setReplyTo(bySeq.get(Number(line.id)) ?? null) : undefined}
      onRetry={(line) => {
        if (!online) return
        const o = outbox.find((x) => x.clientMessageId === line.id)
        if (o) post(o)
      }}
      foot={
        writable ? (
          <ConversationComposer
            to={composerTo ?? (conversation.kind === 'direct' && !(segment === 'office' && role !== 'Staff') ? title.split(' ')[0]! : title)}
            value={draft}
            onChange={setDraft}
            blocked={!online}
            caution={asOffice && restricted ? t('noContact') : undefined}
            held={files.some((f) => f.status !== 'ready')}
            attach={
              filesOn && !filesOff
                ? { label: t(files.length >= MOST_FILES ? 'files.attachFull' : 'files.attach'), accept: ACCEPTS, disabled: files.length >= MOST_FILES, onFiles: attaching.add }
                : undefined
            }
            tray={
              files.length ? (
                <>
                  <FileTray files={files} actions={attaching} schoolId={schoolId} conversationId={id} role={role} online={online} />
                  {whyHeld(files, online) && <p className={`m-0 px-1 text-phone-footnote ${whyHeld(files, online) === 'files.whyRejected' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]'}`}>{t(whyHeld(files, online)!)}</p>}
                </>
              ) : filesOff ? (
                <p role="status" className="m-0 px-1 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('files.off')}</p>
              ) : undefined
            }
            voice={asSchool && officeFace ? { face: officeFace, text: t('seesOffice', { name: title.split(' ')[0] }) } : undefined}
            placeholder={asSchool ? t('replyAsOffice') : undefined}
            onSend={() => {
              const ids = files.flatMap((f) => (f.status === 'ready' && f.attachmentId ? [f.attachmentId] : []))
              post({ clientMessageId: crypto.randomUUID(), text: draft.trim(), replyToSeq: replyTo?.seq, attachmentIds: ids.length ? ids : undefined, status: 'sending' })
              setDraft('')
              setReplyTo(null)
              setFiles(() => [])
            }}
            replying={replyTo ? { name: nameOf(replyTo).name, text: quoteOf(replyTo.text), onStop: () => setReplyTo(null) } : undefined}
            back={{ label: t('back'), onPress: onBack }}
          />
        ) : (
          <p className="m-0 border-t-[.5px] border-[rgb(var(--separator))] px-4.5 py-3 text-sm text-[rgb(var(--text-secondary))]">{t('readOnly')}</p>
        )
      }
    />
  )
}
