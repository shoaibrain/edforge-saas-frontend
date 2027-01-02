/**
 * Today's absence notes (design absence-notes/notes): the morning's absent
 * children, the school's note, and one button that puts their families on the
 * text queue. A dry run first leaves out whoever has since been marked present.
 */
import { createPortal } from 'react-dom'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, CircleCheck, Clock, Info, ListPlus, ChevronLeft, MessageCircle } from 'lucide-react'
import type { AbsenceTextSendDto } from '@aibrains/shared-types'
import { useAbsenceNoteQueue, useAbsenceNoteTemplate, useCheckAbsenceNotes, useTextConsents, useQueueAbsenceNotes } from '@edforge/api-client/hooks'
import { isRefusal, readApiError } from '@edforge/api-client/errors'
import { Avatar, Button, EmptyState, ErrorState, OfflineLine, SaveBar, SaveBarRoom, Skeleton, useOnlineStatus, useConversationDevice, cn } from '@edforge/ui'
import { formatSchoolTime } from '@edforge/date-utils'
import { NOTES_REFUSED, Refused } from './Refused'
import { AbsentRegister } from './AbsentRegister'
import { NotePanel } from './NotePanel'
import { Calm, card, mainButton, quiet } from './parts'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { useAbsenceDay } from './useAbsenceDay'
import { children, classGroups, excusedCount, noteDay, previewDay, families, firstName, consentHold, holdsOf, notFinalOf, classList, theirFamilies, sendPlan } from './model'
import { readQueued, writeQueued } from './sent'

export function NotesView({ schoolId, date, sends, writes, mine, onOpenQueue, onRefused, back = { label: 'Today', href: '/home' } }: {
  schoolId: string
  date: string
  /** The office puts families on the queue; leaders and teachers read. */
  sends: boolean
  /** May write and approve the school's note. */
  writes: boolean
  mine: boolean
  onOpenQueue: () => void
  /** The server refused the reader, so the frame draws this as a page of its own. */
  onRefused?: (refused: boolean) => void
  /** Where Back goes on phone and iPad, where the bar stands in the dock's place. */
  back?: { label: string; href: string }
}) {
  const online = useOnlineStatus()
  const school = useSchoolChoices().activeSchool?.name
  const day = useAbsenceDay(schoolId, date, { mine })
  const note = useAbsenceNoteTemplate(schoolId)
  // A teacher who isn't given the school's note still reads who is absent.
  const template = mine && note.state !== 'ready' && note.state !== 'loading' && note.state !== 'off' ? { ...note, state: 'ready' as const, data: undefined } : note
  const device = useConversationDevice()
  const phone = device === 'phone'
  const navigate = useNavigate()
  const [leftOut, setLeftOut] = useState<ReadonlySet<string>>(new Set())
  const [queued, setQueued] = useState<{ n: number; call: string[]; other: string[]; at: number; waiting: string[] } | null>(null)
  const check = useCheckAbsenceNotes(schoolId)
  const [dry, setDry] = useState<AbsenceTextSendDto>()
  const [sent, setSent] = useState(() => readQueued(schoolId, date))
  const textQueue = useAbsenceNoteQueue(schoolId, { canRead: sends })
  // Switched off, the server takes a send and queues nothing, so none is offered.
  const queueOff = textQueue.state === 'off'
  const queue = useQueueAbsenceNotes(schoolId)

  // A teacher reads their own classes' children, whatever the school's list holds.
  const records = useMemo(() => {
    if (!mine || !day.classes) return day.records ?? []
    const own = new Set(day.classes.map((c) => c.sectionId))
    // A record that names no class stays: the server already gives a teacher only their own students.
    return (day.records ?? []).filter((r) => {
      const id = r.ownerSectionId ?? r.sectionId
      return !id || own.has(id)
    })
  }, [mine, day.records, day.classes])
  const waiting = useMemo(() => new Set(day.waiting ?? []), [day.waiting])
  const absentIds = useMemo(() => classGroups(records, day.classes ?? [], waiting, new Map()).flatMap((g) => g.children.map((c) => c.studentId)), [records, day.classes, waiting])
  const idsKey = absentIds.join(',')
  const ready = !day.loading && !day.failed && template.state === 'ready'
  // A leader who doesn't send still reads which families a text can't reach, once there is a note to send.
  const leads = writes && !sends
  const checks = sends || (leads && !!template.data)
  const runCheck = check.mutate
  useEffect(() => {
    if (!checks || !ready || !online || !idsKey) return
    runCheck({ date, studentIds: idsKey.split(',') }, { onSuccess: setDry })
  }, [checks, ready, online, idsKey, date, runCheck])

  const dryHolds = useMemo(() => holdsOf(dry), [dry])
  // Consent is read only for the families the dry run could otherwise reach.
  const askIds = useMemo(() => (checks && dry ? absentIds.filter((id) => !dryHolds.has(id)) : []), [checks, dry, absentIds, dryHolds])
  const consents = useTextConsents(schoolId, askIds)
  const holds = useMemo(() => {
    const guardians = new Map((dry?.recipients ?? []).map((r) => [r.studentId, r.guardianId]))
    const all = new Map(dryHolds)
    for (const [id, rows] of consents.byStudent) {
      const hold = consentHold(rows, guardians.get(id))
      if (hold && !all.has(id)) all.set(id, hold)
    }
    // Who has come in since is the sender's to leave out; a reader sees the morning's register.
    if (leads) for (const [id, hold] of all) if (hold === 'here') all.delete(id)
    return all
  }, [dry, dryHolds, consents.byStudent, leads])
  // Who goes by text and who needs a call is only counted once both are known.
  const counted = !!dry && askIds.every((id) => consents.byStudent.has(id))
  // A class the dry run finds unfinished waits with the rest. The check itself still asks about its children.
  const unfinished = useMemo(() => {
    const ids = notFinalOf(dry)
    return new Set([...waiting, ...records.flatMap((r) => (ids.has(r.studentId) ? [r.ownerSectionId ?? r.sectionId ?? ''] : []))])
  }, [dry, records, waiting])
  const groups = useMemo(() => {
    const ids = notFinalOf(dry)
    return classGroups(records.filter((r) => !ids.has(r.studentId)), day.classes ?? [], unfinished, holds)
  }, [dry, records, day.classes, unfinished, holds])
  const wanted = useMemo(() => sendPlan(groups, leftOut), [groups, leftOut])
  // Families already put on the queue today are not put on again.
  const plan = useMemo(() => sendPlan(groups, new Set([...leftOut, ...sent.ids])), [groups, leftOut, sent.ids])
  const all = groups.flatMap((g) => g.children)
  const waitingNames = (day.classes ?? []).filter((c) => unfinished.has(c.sectionId)).map((c) => c.sectionName ?? 'A class')
  const asOf = day.readAt ? formatSchoolTime(new Date(day.readAt)) : undefined

  const refusedCode = readApiError(check.error).code
  const refused = template.state !== 'off' && (day.refused || template.state === 'refused' || (sends && refusedCode === 'ABSENCE_NOTE_NOT_ALLOWED'))
  useEffect(() => onRefused?.(refused), [refused, onRefused])

  if (template.state === 'off') {
    return <Calm title={`${school ?? 'This school'} doesn’t send absence notes from EdForge.`} detail="Homeroom teachers still take attendance, and families see it in the app. An organization admin can turn absence notes on in Settings." />
  }
  if (refused) return <Refused {...NOTES_REFUSED} />
  if (day.failed || template.state === 'failed') {
    return <ErrorState title="Couldn't load today’s absences" onRetry={() => { day.retry(); template.refetch() }} />
  }
  if (day.loading || template.state === 'loading') {
    return (
      <div aria-busy="true">
        <p role="status" className="sr-only">Loading today’s absences…</p>
        <Skeleton className="mb-4.5 h-6 w-3/5" />
        <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px]">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl phone:hidden" />
        </div>
      </div>
    )
  }

  // With no approved note, the office can't send and can't write one: it reads, as a leader does.
  const acts = sends && (writes || template.state !== 'missing')
  const allSent = sends && !queued && counted && wanted.studentIds.length > 0 && plan.studentIds.length === 0
  if (allSent) {
    return (
      <EmptyState
        icon={<CircleCheck />}
        title="These families are already on your text queue"
        description={`They were put there${sent.at ? ` at ${formatSchoolTime(new Date(sent.at))}` : ''} and take about two minutes to show. You send each note from your phone.`}
        action={
          <Button variant="filled" className={mainButton} onClick={onOpenQueue}>
            <MessageCircle aria-hidden="true" />
            Open the text queue
          </Button>
        }
      />
    )
  }

  if (queued) {
    return (
      <div role="status" className={cn(card, 'flex max-w-190 items-start gap-3.5 p-5')}>
        <Check aria-hidden="true" strokeWidth={2.5} className="h-6.5 w-6.5 flex-none text-state-success-fg" />
        <div className="min-w-0 flex-1 text-base leading-6 text-text-primary">
          <p className="m-0 mb-2.5 text-text-primary">
            <b className="font-semibold">{`${families(queued.n)} ${queued.n === 1 ? 'is' : 'are'} going on your text queue.`}</b>{' '}
            {`Put there at ${formatSchoolTime(new Date(queued.at))}; they show up in about two minutes. Nothing has been sent yet: you send each note from your phone.`}
          </p>
          {queued.call.length > 0 && (
            <p data-clarity-mask="true" className="mb-2.5 text-text-secondary">{`${theirFamilies(queued.call)} can’t be reached by text. Call them.`}</p>
          )}
          {queued.other.length > 0 && (
            <p data-clarity-mask="true" className="mb-2.5 text-text-secondary">{`Can’t be reached by text: ${queued.other.join(', ')}.`}</p>
          )}
          <ul aria-label={`${families(queued.waiting.length)} on the way to the queue`} className="my-1 flex list-none flex-wrap gap-1.5 p-0">
            {queued.waiting.map((n, i) => (
              <li key={`${n}-${i}`} title={n} data-clarity-mask="true">
                <Avatar decorative name={n} personKind="student" className="h-9 w-9 text-sm" />
              </li>
            ))}
          </ul>
          <Button variant="filled" className={cn('mt-3.5', mainButton)} onClick={onOpenQueue}>
            <MessageCircle aria-hidden="true" />
            Open the text queue
          </Button>
        </div>
      </div>
    )
  }

  // Everyone is in school only when the absences and the classes' attendance were both read, now.
  const excused = excusedCount(records)
  const excusedLine = excused === 0 ? '' : ` ${children(excused)} ${excused === 1 ? 'is' : 'are'} excused, so no note goes to ${excused === 1 ? 'that family' : 'those families'}.`
  if (all.length === 0) {
    if (day.stale || (!mine && day.waiting === null)) {
      return <ErrorState title="Couldn’t check today’s attendance, so this page can’t say who is absent" onRetry={day.retry} />
    }
    if (unfinished.size > 0) {
      return <EmptyState icon={<Clock />} title="No absent children so far" description={`${waitingNames.join(', ') || 'Some classes'} ${waitingNames.length === 1 ? 'hasn’t' : 'haven’t'} finished attendance yet.${excusedLine}`} />
    }
    return (
      <EmptyState
        icon={<CircleCheck />}
        title={
          excused > 0
            ? mine ? 'No children in your classes need a note' : 'No absent children need a note'
            : mine ? 'No one in your classes is absent today' : 'Everyone is in school today'
        }
        description={mine && excused === 0
          ? `Attendance${asOf ? ` at ${asOf}` : ''} shows no absent children in your classes. If someone is marked absent later, they show up here.`
          : `Attendance${asOf ? ` at ${asOf}` : ''} shows no ${excused > 0 ? 'unexcused absences' : 'absent children, so there are no notes to send'}.${excusedLine} If a class marks someone absent later, they show up here.`}
      />
    )
  }

  const here = all.filter((c) => c.hold === 'here')
  const absentNow = all.length - here.length
  const sample = firstName(all.find((c) => c.hold !== 'here')?.name)
  const noTemplate = template.state === 'missing'
  // A teacher sees the children, never the note.
  const showNote = !noTemplate && !!template.data && !mine
  const mayQueue = acts && !noTemplate && !queueOff
  const send = () => {
    const key = `${date} ${plan.studentIds.join(',')}`
    // The same families sent again keep their id, so a retry queues nobody twice.
    const now = readQueued(schoolId, date)
    const attempt = now.attempt?.key === key ? now.attempt : { key, id: crypto.randomUUID() }
    writeQueued(schoolId, date, { ...now, attempt })
    const studentIds = plan.studentIds
    queue.mutate(
      { date, studentIds, requestId: attempt.id },
      {
        onSuccess: () => {
          // A family the queue can't reach was not put on it: it stays listed to call, and can be queued once it can be reached.
          const unreached = new Set(plan.unreachable.map((c) => c.studentId))
          const taken = { ids: [...new Set([...now.ids, ...studentIds.filter((id) => !unreached.has(id))])], at: Date.now(), reachable: plan.reachable }
          writeQueued(schoolId, date, taken)
          setSent(taken)
          setQueued({
            n: plan.reachable,
            at: Date.now(),
            // A parent the school mustn't contact, or with no parent on file, is never offered a call.
            call: plan.unreachable.filter(canCall).map((c) => c.name),
            other: plan.unreachable.filter((c) => !canCall(c)).map((c) => c.name),
            waiting: all.filter((c) => !c.hold && !leftOut.has(c.studentId) && !now.ids.includes(c.studentId)).map((c) => c.name),
          })
        },
      },
    )
  }
  const action = phone ? `Queue ${families(plan.reachable)}` : `Put ${families(plan.reachable)} on the text queue`
  const toCall = plan.unreachable.filter(canCall).length
  const noContact = plan.unreachable.length - toCall
  const templateMissing = readApiError(queue.error).code === 'ABSENCE_TEMPLATE_REQUIRED'

  return (
    <>
      {!online && <OfflineLine offline savesHere={false} asOf={asOf ?? ''} note="nothing can be sent until you’re back online" className="mb-2" />}
      <p className="m-0 mb-4 text-phone-body leading-6.25 text-text-primary">
        <b className="font-semibold">{unfinished.size
          ? `${children(absentNow)}${mine ? ' in your classes' : ''} absent so far,`
          : `${children(absentNow)}${mine ? ' in your classes' : ''} ${absentNow === 1 ? 'is' : 'are'} absent today,`}</b> {noteDay(date)}.{excusedLine}
      </p>
      {day.stale && <p role="status" className="mb-4 text-sm leading-5 text-state-warning-fg">{`Couldn’t refresh. This is attendance as of ${asOf}.`}</p>}
      {!acts && (
        <p className={cn('-mt-2 mb-5', quiet)}>
          {noTemplate && !writes && !mine
            ? 'The school has no approved absence note yet, so none can go out. The principal, vice principal or an organization admin writes and approves it here.'
            : noTemplate && !mine
              ? 'The school office sends these notes each morning once the note is approved.'
              : 'The school office sends these notes each morning from its text queue.'}
        </p>
      )}
      {here.length > 0 && (
        <Note>
          <b className="font-semibold">{`${here.map((c) => c.name).join(', ')} ${here.length === 1 ? 'is' : 'are'} no longer marked absent,`}</b>{' '}
          {`so ${here.length === 1 ? 'that family is' : 'those families are'} left out.${mayQueue && counted ? ` ${families(plan.reachable)} ${plan.reachable === 1 ? 'goes' : 'go'} on the text queue.` : ''}`}
        </Note>
      )}
      {sends && queueOff && <Note>The school’s text queue is off, so nothing can be queued from here. An organization admin can turn it on in Settings.</Note>}
      {mayQueue && counted && plan.studentIds.length < wanted.studentIds.length && (
        <Note>{`${families(wanted.studentIds.length - plan.studentIds.length)} already ${wanted.studentIds.length - plan.studentIds.length === 1 ? 'is' : 'are'} on your text queue today. The button adds only the others.`}</Note>
      )}
      {unfinished.size > 0 && (
        <Note>
          <b className="font-semibold">{`${classList(waitingNames) || 'Some classes'} ${waitingNames.length === 1 ? 'hasn’t' : 'haven’t'} finished attendance yet,`}</b>{' '}
          {`so ${waitingNames.length === 1 ? 'its' : 'their'} children aren’t here. They join when the homeroom teacher saves.${mine ? '' : ' A child marked late never gets a note.'}`}
        </Note>
      )}
      {acts && check.isError && (
        <Note>
          Couldn’t check who is still absent.{' '}
          <button type="button" className="border-0 bg-transparent p-0 font-semibold text-[inherit] underline" onClick={() => runCheck({ date, studentIds: absentIds }, { onSuccess: setDry })}>
            Try again
          </button>
        </Note>
      )}
      {acts && consents.failed && (
        <Note>
          Couldn’t check which families have agreed to texts. The text queue holds back anyone who hasn’t.{' '}
          <button type="button" className="border-0 bg-transparent p-0 font-semibold text-[inherit] underline" onClick={consents.refetch}>
            Try again
          </button>
        </Note>
      )}
      <div className={cn('grid items-start gap-7 phone:gap-5 lg:gap-6 xl:gap-7', (showNote || (noTemplate && writes)) && 'lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px]')}>
        {noTemplate && writes && <div className="lg:order-first"><NotePanel schoolId={schoolId} template={null} sends={sends} writes={writes} sample={sample} date={previewDay(date)} /></div>}
        <AbsentRegister
          groups={groups}
          leftOut={leftOut}
          asOf={asOf}
          why={!noTemplate && (acts || leads)}
          onToggle={acts ? (id) => setLeftOut((s) => { const next = new Set(s); if (!next.delete(id)) next.add(id); return next }) : undefined}
        />
        {showNote && <NotePanel schoolId={schoolId} template={template.data!} sends={sends} writes={writes} sample={sample} date={previewDay(date)} />}
      </div>
      {mayQueue && (
        <>
          <SaveBarRoom />
          {createPortal(<SaveBar
            state={queue.isPending ? 'saving' : queue.isError ? 'error' : 'changed'}
            summary={phone ? undefined : !online ? 'Needs the internet to put families on the queue' : !counted ? undefined : (
              <>
                {families(plan.reachable)} by text
                {toCall > 0 && <span className="font-normal text-text-secondary">{` · ${toCall} to call instead`}</span>}
              </>
            )}
            detail={!phone && counted && noContact ? `${noContact} can’t be reached by text` : undefined}
            // Where the dock would stand, the bar carries the way back.
            lead={device === 'desktop' ? undefined : (
              <button type="button" className="circ ef-glass-clear-control" onClick={() => void navigate({ to: back.href as string })}>
                <ChevronLeft aria-hidden="true" />
                <span className="nm">{back.label}</span>
              </button>
            )}
            icon={<ListPlus aria-hidden="true" className="h-5 w-5" />}
            action={action}
            busyLabel="Putting them on the queue"
            error={{ what: 'Couldn’t put the families on the queue.', rest: templateMissing ? 'The school has no approved note yet.' : isRefusal(queue.error) ? 'Nothing was added.' : 'They may have been added; trying again adds nobody twice.' }}
            blocked={!online ? (phone ? '' : 'Needs the internet') : textQueue.state === 'loading' ? 'Checking the text queue' : !dry ? 'Checking who is still absent' : !counted && !consents.failed ? 'Checking who has agreed to texts' : plan.studentIds.length === 0 ? 'No family is chosen' : sent.ids.length > 0 && counted && plan.reachable === 0 ? 'No other family can get a text' : undefined}
            onAction={send}
          />, document.body)}
        </>
      )}
    </>
  )
}

const canCall = (c: { hold: string | null }) => c.hold === 'no_phone' || c.hold === 'no_consent' || c.hold === 'phone_changed'

function Note({ children: content }: { children: ReactNode }) {
  return (
    <p role="status" data-clarity-mask="true" className="mb-4 flex items-start gap-2.5 rounded-xl bg-state-warning-bg px-3.5 py-3 text-sm leading-5 text-state-warning-fg">
      <Info aria-hidden="true" className="h-5 w-5 flex-none" />
      <span>{content}</span>
    </p>
  )
}
