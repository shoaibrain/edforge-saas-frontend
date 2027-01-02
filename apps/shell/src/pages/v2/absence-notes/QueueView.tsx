/**
 * The text queue (design absence-notes/queue): one family at a time, each sent
 * by a person's own tap. EdForge records only opened or skipped, never that a
 * message arrived.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, CircleCheck, Clock, ExternalLink, ListPlus, MessageSquare, Minus } from 'lucide-react'
import type { WhatsappQueueItemDto } from '@aibrains/shared-types'
import { useAbsenceNoteDone, useAbsenceNoteQueue, useMarkAbsenceNote } from '@edforge/api-client/hooks'
import { Avatar, Button, EmptyState, ErrorState, OfflineLine, Skeleton, useOnlineStatus, buttonVariants, cn } from '@edforge/ui'
import { formatSchoolTime } from '@edforge/date-utils'
import { Refused } from './Refused'
import { Bubble, Calm, card, quiet } from './parts'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { onTheWay, readQueued } from './sent'
import { BLOCKED, families, firstName, maskedNumber, queueKey, queueView, type Done } from './model'

/** The most the server sends at once: a full page may have more behind it. */
const PAGE = 25
const groupHead = 'mx-4 mb-1 mt-3 text-phone-footnote font-semibold leading-4.5 text-text-secondary'

/** `by` is unset for what this visit did, and null when the server can't name who did. */
const doneWords = (d: Done) => {
  const did = d.status === 'skipped' ? 'Skipped' : 'Opened'
  if (d.by === undefined) return d.status === 'skipped' ? did : `${did} by you`
  return d.by ? `${did} by ${d.by}` : did
}

/** The absence note inside the chat link, to show what the person is about to send. */
function messageOf(link: string): { title: string; body: string } | null {
  try {
    const text = new URL(link).searchParams.get('text')
    if (!text) return null
    const [title, ...body] = text.split('\n')
    return { title, body: body.join('\n') }
  } catch {
    return null
  }
}

function Row({ item, sub, end, dim }: { item: WhatsappQueueItemDto; sub: string; end?: ReactNode; dim?: boolean }) {
  return (
    <li data-clarity-mask="true" className="relative flex min-h-13 items-center gap-3 py-2 pe-3 ps-4 before:absolute before:start-15 before:end-0 before:top-0 before:h-[0.5px] before:bg-separator first:before:hidden">
      <Avatar decorative name={item.studentName ?? item.guardianName ?? '?'} personKind="student" className="h-8 w-8 flex-none text-xs" />
      <span className="min-w-0 flex-1">
        <b className={cn('block text-phone-subhead font-medium leading-5.25', dim && 'text-text-secondary')}>{item.guardianName ?? 'No parent on file'}</b>
        <span className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</span>
      </span>
      {end}
    </li>
  )
}

export function QueueView({ schoolId, date, sends, onSendNotes }: { schoolId: string; date: string; sends: boolean; onSendNotes: () => void }) {
  const online = useOnlineStatus()
  const queue = useAbsenceNoteQueue(schoolId, { canRead: sends })
  const mark = useMarkAbsenceNote(schoolId)
  const earlier = useAbsenceNoteDone(schoolId, { canRead: sends })
  /** What this visit did. What was done before it comes from the server. */
  const [mine, setDone] = useState<Done[]>([])
  const done = useMemo(() => {
    const here = new Set(mine.map((d) => queueKey(d.item)))
    const before = (earlier.data ?? [])
      .filter((d) => !here.has(queueKey(d)))
      .map((d): Done => ({ item: { sendId: d.sendId, party: d.party, queuedAt: d.at, title: d.title ?? '', guardianName: d.guardianName, studentName: d.studentName }, status: d.status, at: Date.parse(d.at), by: d.byName ?? null }))
      .sort((a, b) => a.at - b.at)
    return [...before, ...mine]
  }, [earlier.data, mine])
  const [failed, setFailed] = useState<{ item: WhatsappQueueItemDto; status: Done['status'] } | null>(null)
  const school = useSchoolChoices().activeSchool?.name
  // Notes still on the way arrive in about two minutes, so the queue asks again until they are here.
  const readAt = useMemo(() => (queue.data ? Date.now() : 0), [queue.data])
  const coming = queue.data?.pending ?? (queue.data && queue.data.items.length === 0 && done.length === 0 ? onTheWay(readQueued(schoolId, date), readAt) : 0)
  const arriving = coming > 0 && queue.data?.items.length === 0
  const { refetch } = queue
  useEffect(() => {
    if (!arriving || !online) return
    const timer = setInterval(() => void refetch(), 30_000)
    return () => clearInterval(timer)
  }, [arriving, online, refetch])

  if (!sends || queue.state === 'refused' || queue.data?.readOnly) {
    return <Refused title="You can’t open the text queue" who="The school office texts families from it: an organization admin or office staff." />
  }
  if (queue.state === 'off') return <Calm title={`${school ?? 'This school'} doesn’t text families from EdForge.`} detail="Families still get the school’s notes in Messages. An organization admin can turn the text queue on in Settings." />
  if (queue.state === 'failed' || queue.state === 'missing') return <ErrorState title="Couldn't load the text queue" onRetry={queue.refetch} />
  if (queue.state === 'loading' || !queue.data || (earlier.state === 'loading' && queue.data.items.length === 0)) {
    return (
      <div aria-busy="true">
        <p role="status" className="sr-only">Loading the text queue…</p>
        <Skeleton className="mb-4 h-5 w-3/5" />
        <Skeleton className="mb-4.5 h-9 w-full" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    )
  }

  const items = queue.data.items
  const pending = coming
  const more = items.length >= PAGE
  const view = queueView(items, done)
  const record = (item: WhatsappQueueItemDto, status: Done['status']) => {
    // Nothing is kept offline, so a tap there says it didn't happen instead of waiting to send.
    if (!online) return setFailed({ item, status })
    setFailed(null)
    mark.mutate(
      { sendId: item.sendId, party: item.party, queuedAt: item.queuedAt, status },
      {
        onSuccess: (result) => setDone((list) => (list.some((d) => queueKey(d.item) === queueKey(item)) ? list : [...list, { item, status: result.status, at: Date.now() }])),
        onError: () => setFailed({ item, status }),
      },
    )
  }

  if (items.length === 0 && done.length === 0) {
    // A refresh that failed can't say the queue is empty.
    if (queue.stale) return <ErrorState title="Couldn’t refresh the text queue" onRetry={queue.refetch} />
    if (pending > 0) {
      return (
        <>
          <div role="status" className="mb-4 flex items-start gap-3 rounded-xl bg-background-secondary px-4 py-3.5 text-phone-subhead leading-5.5 text-text-primary">
            <Clock aria-hidden="true" className="mt-px h-5 w-5 flex-none text-text-secondary" />
            <span>
              <b className="font-semibold">{`Absence notes for ${families(pending)} are on the way.`}</b> They appear here in about two minutes, one row for each family.
            </span>
          </div>
          <ol aria-label={`${families(pending)} on the way`} className="mb-4.5 mt-2.5 flex list-none flex-wrap gap-1.5 p-0">
            {Array.from({ length: Math.min(pending, PAGE) }, (_, i) => (
              <li key={i} className="h-9 w-9 rounded-full border-[1.5px] border-dashed border-[rgb(var(--border-primary))]" />
            ))}
          </ol>
          <p className="ef-fresh">{`As of ${formatSchoolTime(new Date(readAt))}`}</p>
        </>
      )
    }
    return (
      <EmptyState
        icon={<MessageSquare />}
        title="No families waiting"
        description="When you send today’s absence notes by text, each family lands here about two minutes later, ready to open one by one."
        action={
          <Button variant="filled" className="touch:text-base touch:leading-5.5 [&_svg]:h-5 [&_svg]:w-5" onClick={onSendNotes}>
            <ListPlus aria-hidden="true" />
            Send today’s absence notes
          </Button>
        }
      />
    )
  }

  const { current, waiting, blocked } = view
  const firstQueued = items.map((i) => i.queuedAt).sort()[0]
  const from = firstQueued ? `Absence notes from ${formatSchoolTime(new Date(firstQueued))}` : null
  const opened = done.filter((d) => d.status === 'opened').length
  const finished = !current && blocked.length === 0 && pending === 0 && !queue.stale && !more
  const strip = [...done.map((d) => ({ item: d.item, at: d.status as string })), ...(current ? [{ item: current, at: 'current' }] : []), ...waiting.map((item) => ({ item, at: 'waiting' })), ...blocked.map((item) => ({ item, at: 'blocked' }))]
  const WORD: Record<string, string> = { opened: 'opened', skipped: 'skipped', current: 'now', waiting: 'waiting', blocked: 'can’t be reached by text' }
  const message = current?.link ? messageOf(current.link) : null
  // After an open the card moves on by itself, and says it is the next family.
  const next = mine.at(-1)?.status === 'opened'
  const openLabel = current ? `${next ? 'Next: open' : 'Open'} the text to ${firstName(current.guardianName)}` : ''

  return (
    <>
      {!online && <OfflineLine offline savesHere={false} asOf={formatSchoolTime(new Date(readAt))} note="texts can’t be opened until you’re back online" className="mb-2" />}
      <p className="m-0 mb-1.5 text-base leading-6 text-text-primary">
        <b className="font-semibold">{finished ? `All ${families(done.length)} done.` : more ? `${families(opened)} opened so far.` : `${opened} of ${families(view.openable)} opened.`}</b>{' '}
        {finished
          ? `${opened} ${opened === 1 ? 'text' : 'texts'} opened, ${done.length - opened} skipped. EdForge knows only that each text was opened; your phone shows whether it arrived.`
          : [from, blocked.length > 0 && `${families(blocked.length)} can’t be reached by text`].filter(Boolean).join('; ') + (from || blocked.length ? '.' : '')}
      </p>
      {(earlier.state === 'failed' || earlier.stale) && (
        <p role="status" className="mb-2 text-sm leading-5 text-state-warning-fg">
          Couldn’t load the families already done today. <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={earlier.refetch}>Try again</button>
        </p>
      )}
      {queue.stale && <p role="status" className="mb-2 text-sm leading-5 text-state-warning-fg">Couldn’t refresh the queue, so it may be out of date.</p>}
      <ol aria-label="Families on the queue, in order" className="mb-4.5 mt-2.5 flex list-none flex-wrap gap-1.5 p-0">
        {strip.map(({ item, at }) => (
          <li key={queueKey(item)} aria-label={`${item.studentName ?? 'A student'}, ${WORD[at]}`} data-clarity-mask="true" className={cn('relative rounded-full', at === 'current' && 'after:absolute after:-inset-1 after:rounded-full after:shadow-[0_0_0_2px_rgb(var(--tint))]')}>
            <Avatar decorative name={item.studentName ?? '?'} personKind="student" className={cn('h-9 w-9 text-sm', (at === 'opened' || at === 'skipped') && 'opacity-40', at === 'blocked' && 'opacity-55')} />
            {(at === 'opened' || at === 'skipped' || at === 'blocked') && (
              <span aria-hidden="true" className={cn('absolute -bottom-0.75 -end-0.75 grid h-4.5 w-4.5 place-items-center rounded-full bg-background-secondary shadow-[0_0_0_1.5px_rgb(var(--background-primary))]', at === 'blocked' ? 'text-text-secondary' : 'text-text-primary')}>
                {at === 'opened' ? <Check className="h-3 w-3 stroke-3" /> : <Minus className="h-3 w-3 stroke-3" />}
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_380px]">
        {current && (
          <section aria-label="Family to message now" className={cn(card, 'px-5 pb-5 pt-4.5 lg:sticky lg:top-18')}>
            {mine.at(-1)?.status === 'opened' && (
              <div role="status" data-clarity-mask="true" className="mb-4 mt-3.5 flex items-start gap-2.5 rounded-xl bg-background-tertiary px-3.5 py-3 text-sm leading-5">
                <CircleCheck aria-hidden="true" strokeWidth={2.5} className="h-5 w-5 flex-none" />
                <span>
                  <b className="font-semibold">{`Opened the text to ${firstName(mine.at(-1)!.item.guardianName)} at ${formatSchoolTime(new Date(mine.at(-1)!.at))}.`}</b> Send it there; EdForge can’t see whether it arrived.
                </span>
              </div>
            )}
            <p className="m-0 mb-3 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{`${next ? 'Next family · ' : 'Family '}${view.position}${more ? '' : ` of ${view.openable}`}`}</p>
            <div data-clarity-mask="true" className="flex items-center gap-3.5">
              <span aria-hidden="true" className="relative h-14 w-14 flex-none">
                <Avatar decorative name={current.guardianName ?? '?'} className="absolute start-0 top-0 h-8.5 w-8.5 text-xs" />
                <Avatar decorative name={current.studentName ?? '?'} personKind="student" className="absolute bottom-0 end-0 h-7 w-7 text-xs" />
              </span>
              <div className="min-w-0">
                <h2 className="ef-display m-0 text-2xl leading-7.5">{current.guardianName}</h2>
                <p className={cn('m-0 mt-0.5 tabular-nums', quiet)}>{`For ${current.studentName}`}</p>
                {maskedNumber(current.link) && <p className={cn('m-0 mt-0.5 tabular-nums', quiet)}>{maskedNumber(current.link)}</p>}
              </div>
            </div>
            {message && (
              <>
                <p className="mb-1.5 mt-4.5 text-phone-footnote font-semibold leading-4.5 text-text-secondary">The message, ready in your texts</p>
                <Bubble title={message.title} body={message.body} foot="You press send there" className="mb-1 ms-5.5 mt-0 pb-2" />
              </>
            )}
            {failed && queueKey(failed.item) === queueKey(current) && (
              <p role="alert" className="mt-3 text-sm leading-5 text-state-danger-fg">
                {failed.status === 'opened' ? 'Couldn’t record that you opened it. ' : 'Couldn’t skip this family. '}
                <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={() => record(failed.item, failed.status)}>Try again</button>
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2 phone:justify-center">
              {online ? (
                <a
                  href={current.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => record(current, 'opened')}
                  className={cn(buttonVariants({ variant: 'filled' }), 'min-h-12 text-base leading-5.5 phone:basis-full [&_svg]:h-5 [&_svg]:w-5')}
                >
                  <ExternalLink aria-hidden="true" />
                  {openLabel}
                </a>
              ) : (
                <Button variant="filled" className="min-h-12 text-base leading-5.5 phone:basis-full [&_svg]:h-5 [&_svg]:w-5" aria-disabled="true">
                  <ExternalLink aria-hidden="true" />
                  {openLabel}
                </Button>
              )}
              <Button variant="plain" className="touch:text-base touch:leading-5.5" disabled={mark.isPending} onClick={() => record(current, 'skipped')}>Skip this family</Button>
            </div>
            {!online && <p className="m-0 mt-2 text-phone-footnote leading-4.5 text-text-secondary">{`Opening a text needs the internet. The queue below is as of ${formatSchoolTime(new Date(readAt))}.`}</p>}
          </section>
        )}
        {(waiting.length > 0 || blocked.length > 0 || done.length > 0) && (
          <section aria-label="The rest of the queue" className={cn(card, 'pb-1.5 pt-1')}>
            {waiting.length > 0 && (
              <>
                <h3 className={groupHead}>{`Waiting · ${waiting.length}`}</h3>
                <ul className="m-0 list-none p-0">{waiting.map((i) => <Row key={queueKey(i)} item={i} sub={`For ${i.studentName}`} />)}</ul>
                {more && <p className="mx-4 mb-2 mt-1 text-phone-footnote text-text-secondary">More families come after these.</p>}
              </>
            )}
            {blocked.length > 0 && (
              <>
                <h3 className={groupHead}>{`Can’t be reached by text · ${blocked.length}`}</h3>
                <ul className="m-0 list-none p-0">
                  {blocked.map((i) => (
                    <Row
                      key={queueKey(i)}
                      item={i}
                      sub={[i.blockedReason && BLOCKED[i.blockedReason], i.studentName && `for ${firstName(i.studentName)}`].filter(Boolean).join(' · ')}
                      end={<Button variant="plain" className="touch:text-base touch:leading-5.5" aria-label={`Skip ${i.guardianName ?? i.studentName}`} disabled={mark.isPending} onClick={() => record(i, 'skipped')}>Skip</Button>}
                    />
                  ))}
                </ul>
                {failed && !current && <p role="alert" className="mx-4 my-2 text-sm leading-5 text-state-danger-fg">Couldn’t skip that family. Try again.</p>}
              </>
            )}
            {done.length > 0 && (
              <>
                <h3 className={groupHead}>{`Done · ${done.length}`}</h3>
                <ul className="m-0 list-none p-0">
                  {done.map((d) => <Row key={queueKey(d.item)} item={d.item} dim sub={`${doneWords(d)} · ${formatSchoolTime(new Date(d.at))}`} />)}
                </ul>
              </>
            )}
          </section>
        )}
      </div>
    </>
  )
}
