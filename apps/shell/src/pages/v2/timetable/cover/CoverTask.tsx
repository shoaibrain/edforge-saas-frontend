/**
 * Cover a class (design 2.0.2 academics-timetable-cover): the class that is
 * waiting, the teachers free this period ordered by who knows the class, one
 * picked, and two ways in: Ask (they accept on their own Today) or Assign (it
 * is theirs at once). Once someone covers it, what happens next for them and
 * for the leader. A task page on every device; the leaders only.
 *
 * Reads the class's period from the timetable and the free teachers and the
 * day's offers from #2392 (edforge PR 2461, behind `acadCoverOffers`).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Check, CircleAlert, CircleCheck, RefreshCw, WifiOff } from 'lucide-react'
import {
  Avatar,
  Button,
  EmptyLine,
  InlineAlert,
  PageHead,
  Skeleton,
  SkeletonRow,
  TaskCommit,
  TaskLoadError,
  TaskNoAccess,
  TaskPage,
  cn,
  showHigToast,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useTaskFrame,
} from '@edforge/ui'
import { useCurrentUserAvatar } from '../../../../hooks/useCurrentUserAvatar'
import { useDockPlace } from '@edforge/config/dock-place'
import { readApiError } from '@edforge/api-client/errors'
import {
  useCoverFree,
  useCoverOfferAction,
  useCoverOffers,
  useOfferCover,
  useSectionsSummary,
  useTimetable,
  type CoverFree,
  type CoverOffer,
  type CoverOffers,
  type CreateCoverOffer,
  type KindRead,
} from '@edforge/api-client/hooks'
import { schoolToday } from '@edforge/date-utils'
import { useAuthStore } from '../../../../stores/auth.store'
import { useSettings } from '../../../../lib/shell-context'
import {
  ASKED_JUST_NOW,
  ASSIGN_OFF,
  DENY,
  FREE_FOOT,
  FREE_TITLE,
  LOAD_FAILED,
  NEXT_TITLE,
  NOT_FREE,
  OFFLINE,
  clock,
  coverLead,
  coverSub,
  coverTitle,
  coveredBanner,
  firstName,
  freeLine,
  noneFree,
  theirNext,
  unreachedLine,
  untoldLine,
  yourNext,
  type CoverHead,
} from './words'

const TOUCH = '(hover: none) and (pointer: coarse)'

/** A moment on the school's clock, "10:48". */
function hhmmIn(timeZone: string | undefined, at: Date = new Date()): string {
  const opts = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
  try {
    return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone }).format(at)
  } catch {
    return new Intl.DateTimeFormat('en-GB', opts).format(at)
  }
}

const atClock = (iso: string, timeZone: string | undefined) => clock(hhmmIn(timeZone, new Date(iso)))

type Act = 'ask' | 'assign' | 'release'

/** `waitingFor`: not a failed save; one ask already waits on someone else, so this one can't go. */
type Failed = { act: Act; who: string; staffId?: string; reminder?: boolean; waitingFor?: string; final?: boolean; why?: string }

export interface CoverTaskProps {
  schoolId: string
  sectionId: string
  classPeriodId: string
}

export function CoverTask({ schoolId, sectionId, classPeriodId }: CoverTaskProps) {
  const phone = useIsPhone()
  const touch = useMediaQuery(TOUCH)
  const desk = !phone && !touch
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const settings = useSettings()
  const tz = settings.timezone ?? undefined
  const today = schoolToday(tz)
  const now = hhmmIn(tz)
  const me = useAuthStore((s) => s.user?.name) || 'You'
  const myPhoto = useCurrentUserAvatar()

  const day = useTimetable(schoolId, { sectionId }, today)
  const classes = useSectionsSummary(schoolId, { date: today })
  const free = useCoverFree(schoolId, sectionId, classPeriodId) as KindRead<CoverFree>
  const offers = useCoverOffers(schoolId, { canRead: free.state !== 'refused' }) as KindRead<CoverOffers>
  const offer = useOfferCover(schoolId)
  const act = useCoverOfferAction(schoolId)

  const head: CoverHead | null = useMemo(() => {
    const p = day.data?.periods.find((x) => x.classPeriodId === classPeriodId)
    const fromFree = free.data?.period
    const base = p ?? fromFree
    if (!base) return null
    const count = classes.data?.items.find((c) => c.sectionId === sectionId)?.studentCount
    return {
      sectionName: base.sectionName,
      courseName: p?.courseName ?? null,
      periodName: base.periodName,
      startTime: base.startTime,
      endTime: base.endTime,
      room: p?.room ?? null,
      studentCount: count ?? null,
    }
  }, [day.data, free.data, classes.data, classPeriodId, sectionId])

  const mine = (offers.data?.items ?? []).filter((o) => o.sectionId === sectionId && o.classPeriodId === classPeriodId && o.status !== 'withdrawn')
  const taken = mine.find((o) => o.status === 'taken')
  const open = mine.find((o) => o.status === 'open')
  const askedOf = (staffId: string) => open?.offeredTo.some((t) => t.staffId === staffId) ? (open.remindedAt ?? open.offeredAt) : undefined

  const list = free.data?.free ?? []
  const [picked, setPicked] = useState<string | null>(null)
  const pick = list.find((s) => s.staffId === picked) ?? list.find((s) => askedOf(s.staffId)) ?? list[0]
  const [lastFailed, setFailed] = useState<Failed | null>(null)
  /** The teacher whose cover was cancelled without the message reaching them. */
  const [untold, setUntold] = useState<string | null>(null)
  /** The teacher who was given the class without the message reaching them. */
  const [unreached, setUnreached] = useState<string | null>(null)
  // A lost reply can leave a save that did land: once the offers show it, its failure is gone,
  // and nothing but a failed release is ever retried as a release.
  const landed = lastFailed?.act === 'ask' && !lastFailed.reminder && !!lastFailed.staffId && !!askedOf(lastFailed.staffId)
  const failed = lastFailed && !landed && (lastFailed.act === 'release') === !!taken ? lastFailed : null
  const retry = failed && !failed.waitingFor && !failed.final ? failed.act : null
  const waitingNames = () => open?.offeredTo.map((t) => t.name).filter(Boolean).join(' and ') || 'someone else'

  const title = head ? coverTitle(head) : 'Cover a class'
  const leave = () => (window.history.length > 1 ? window.history.back() : void navigate({ to: '/home' }))
  useTaskFrame({ title: head ? coverTitle(head, true) : 'Cover a class', onCancel: leave })
  useDockPlace({ shape: 'task', kind: 'Cover' })
  const allowed = free.state !== 'refused' && free.state !== 'off'
  // The drawn trail is "Today › Cover …"; someone who may not cover gets none.
  useEffect(() => {
    const send = (items: { label: string; path?: string }[]) => window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: '/academics/timetable', items } }))
    send(allowed ? [{ label: 'Today', path: '/home' }, { label: title }] : [{ label: title }])
    return () => {
      send([])
    }
  }, [allowed, title])

  const pageHead = desk ? <PageHead title={title} sub={head ? coverSub(head) : undefined} className="[&>div]:mb-5" /> : null
  const touchSub = !desk && head ? <p className={cn('mb-4 text-phone-footnote leading-4.5 text-text-secondary', phone ? 'mt-0' : '-mt-1')}>{coverSub(head)}</p> : null
  const frame = (body: ReactNode, foot?: ReactNode) => (
    <TaskPage>
      <div data-unit="academics-timetable-cover" className={cn(!desk && !phone && 'mx-auto max-w-160')}>
        {pageHead}
        {touchSub}
        {body}
      </div>
      {foot}
    </TaskPage>
  )

  // With nothing to commit, a touch task keeps only its way out (the task bar's X); a desktop one has no foot.
  const leaveOnly = desk ? undefined : <TaskCommit wayOut={{ label: 'Cancel', onPress: leave }} />

  if (free.state === 'refused' || free.state === 'off') {
    return frame(<TaskNoAccess title={DENY.title} who={DENY.who} />, leaveOnly)
  }
  if (free.state === 'loading' || (offers.state === 'loading' && !free.data)) {
    return frame(
      <div aria-busy="true">
        <Skeleton className="mb-4 h-4 w-70 rounded-full" />
        <div className="overflow-hidden rounded-xl bg-background-secondary">
          {[0, 1, 2].map((n) => (
            <SkeletonRow key={n} />
          ))}
        </div>
      </div>,
      leaveOnly,
    )
  }
  if (!free.data) {
    const retryLoad = () => void free.refetch()
    return frame(
      <TaskLoadError title={LOAD_FAILED} onRetry={retryLoad} inFoot={!desk} />,
      desk ? undefined : <TaskCommit wayOut={{ label: 'Cancel', onPress: leave }} commit={{ label: 'Try again', icon: <RefreshCw aria-hidden="true" className="size-5" />, onPress: retryLoad }} />,
    )
  }

  const fail = (tried: Failed) => (error: unknown) => {
    const { code } = readApiError(error)
    // Someone else got there first: the offers read says who, so the sheet shows it.
    if (code === 'COVER_OFFER_TAKEN' || code === 'COVER_ALREADY_COVERED' || code === 'COVER_OFFER_EXISTS' || code === 'COVER_OFFER_WITHDRAWN' || code === 'COVER_OFFER_CHANGED') {
      offers.refetch()
      free.refetch()
      if (code === 'COVER_OFFER_EXISTS') setFailed({ ...tried, waitingFor: waitingNames() })
      return
    }
    // The teacher was taken or left since the list was read: read it again, so the pick moves on.
    if (code === 'COVER_STAFF_BUSY' || code === 'COVER_STAFF_NOT_FREE') {
      offers.refetch()
      free.refetch()
      setPicked(null)
      setFailed({ ...tried, final: true, why: NOT_FREE(tried.who) })
      return
    }
    if (code === 'COVER_ASSIGN_DISABLED') return setFailed({ ...tried, final: true, why: ASSIGN_OFF })
    if (code === 'COVER_REMIND_TOO_SOON') return setFailed({ ...tried, final: true, why: ASKED_JUST_NOW })
    // Only the arranger or an admin may cancel, and only until the period ends: trying again can't help.
    setFailed(code === 'COVER_RELEASE_NOT_ARRANGER' || code === 'COVER_PERIOD_ENDED' ? { ...tried, final: true } : tried)
  }

  const released = (who: string) => (o: CoverOffer) => {
    if (o.substituteNotified === false) setUntold(o.released?.name ?? who)
  }

  const run = (what: Act) => {
    setFailed(null)
    setUntold(null)
    setUnreached(null)
    if (what === 'release') {
      const who = taken?.substitute?.name ?? ''
      if (taken) act.mutate({ offerId: taken.offerId, action: 'release', version: taken.version }, { onSuccess: released(who), onError: fail({ act: 'release', who }) })
      return
    }
    if (!pick) return
    const name = pick.name ?? ''
    const tried = { act: what, who: name, staffId: pick.staffId }
    if (what === 'ask') {
      // A reminder has no Undo: withdrawing would cancel the first ask with it.
      if (open && askedOf(pick.staffId)) act.mutate({ offerId: open.offerId, action: 'remind' }, { onSuccess: () => showHigToast({ message: `Asked ${name} again` }), onError: fail({ ...tried, reminder: true }) })
      else if (open) setFailed({ ...tried, waitingFor: waitingNames() })
      else offer.mutate({ sectionId, classPeriodId, staffIds: [pick.staffId] }, { onSuccess: (o: CoverOffer) => showHigToast({ message: `Asked ${name}`, onUndo: () => act.mutate({ offerId: o.offerId, action: 'withdraw' }) }), onError: fail(tried) })
      return
    }
    const onSuccess = (o: CoverOffer) => {
      if (o.substituteNotified === false) setUnreached(name)
      showHigToast({ message: `${name} is covering ${head ? coverTitle(head, true).replace(/^Cover /, '') : 'the class'}`, onUndo: () => act.mutate({ offerId: o.offerId, action: 'release', version: o.version }, { onSuccess: released(name), onError: fail({ act: 'release', who: name }) }) })
    }
    if (open) act.mutate({ offerId: open.offerId, action: 'assign', staffId: pick.staffId }, { onSuccess, onError: fail(tried) })
    else {
      const given = { sectionId, classPeriodId, staffIds: [pick.staffId], assign: pick.staffId } satisfies Omit<CreateCoverOffer, 'schoolId'>
      offer.mutate(given, { onSuccess, onError: fail(tried) })
    }
  }
  const busy = offer.isPending || act.isPending
  // Nothing failed to save, so the commit keeps its own word: the reason sits on the foot's line.
  const waitingLine = failed?.waitingFor ? <span role="status">{`Couldn't ask. Still waiting for ${failed.waitingFor}.`}</span> : undefined
  // Trying again can't help, so the commit keeps its own word and the line only says what happened.
  const notSent = failed?.why ? <span role="status">{failed.why}</span> : failed?.final ? <span role="status"><b>Couldn't undo it.</b> The cover stays.</span> : waitingLine
  const failLine = failed && !notSent ? (
    <>
      <b>{failed.act === 'assign' ? "Couldn't assign it." : failed.act === 'ask' ? "Couldn't ask." : "Couldn't undo it."}</b>{' '}
      {failed.act === 'release' ? 'The cover stays.' : `${firstName(failed.who)} wasn't told.`}
    </>
  ) : undefined
  const offline = !online ? (
    <InlineAlert variant="neutral" icon={<WifiOff aria-hidden="true" className="h-4.5 w-4.5 text-text-secondary" />} className="mb-4">
      {OFFLINE}
    </InlineAlert>
  ) : null

  if (taken?.substitute) {
    const sub = taken.substitute.name ?? ''
    const absent = free.data.signIn === 'read' && free.data.period.teacherSignedIn === false ? free.data.period.teacher?.name : null
    return frame(
      <>
        {offline}
        <InlineAlert variant="neutral" role={undefined} aria-live="polite" icon={<CircleCheck aria-hidden="true" className="h-4.5 w-4.5 text-text-secondary" />} className="mb-5 items-center py-2.5">
          <span className="flex items-center gap-3">
            <span className="min-w-0 flex-1">{head ? coveredBanner(sub, head) : `${sub} is covering the class.`}</span>
            {head?.endTime && now >= head.endTime ? null : (
              <Button variant="plain" size="sm" className="h-8 flex-none leading-5 touch:-my-0.5" disabled={busy || !online} onClick={() => run('release')}>
                Undo
              </Button>
            )}
          </span>
        </InlineAlert>
        {unreached ? (
          <InlineAlert variant="neutral" icon={<CircleAlert aria-hidden="true" className="h-4.5 w-4.5 text-text-secondary" />} className="mb-5">
            {unreachedLine(unreached)}
          </InlineAlert>
        ) : null}
        <Group title={NEXT_TITLE} lined>
          <Row lead={<Avatar name={sub} personId={taken.substitute.staffId} personKind="staff" size="md" />} title={sub} sub={head ? theirNext(sub, head) : undefined} to={`/people/staff/${taken.substitute.staffId}`} />
          <Row lead={<Avatar name={me} src={myPhoto} personKind="staff" size="md" />} title="Your Today" sub={yourNext(sub, head?.sectionName ?? 'The class', absent)} to="/home" />
        </Group>
      </>,
      <TaskCommit
        outcome={notSent ?? `Covered at ${atClock(taken.substitute.acceptedAt, tz)}`}
        failed={notSent ? undefined : failLine}
        footnote={failLine && !notSent ? undefined : 'always'}
        commit={{ label: retry ? 'Try again' : 'Done', onPress: retry ? () => run('release') : leave, enabled: online || !retry }}
        busy={busy ? 'Saving…' : undefined}
      />,
    )
  }

  const lead = coverLead(free.data, now)
  const waiting = pick && askedOf(pick.staffId)
  return frame(
    <>
      {offline}
      {untold ? (
        <InlineAlert variant="neutral" icon={<CircleAlert aria-hidden="true" className="h-4.5 w-4.5 text-text-secondary" />} className="mb-4">
          {untoldLine(untold)}
        </InlineAlert>
      ) : null}
      {lead ? <p className="mx-1 mt-0 mb-5 text-phone-footnote leading-4.5 text-text-secondary">{lead}</p> : null}
      {list.length ? (
        <Group title={FREE_TITLE} foot={FREE_FOOT}>
          <fieldset role="radiogroup" aria-label={FREE_TITLE} className="m-0 min-w-0 border-0 p-0">
            {list.map((s) => {
              const asked = askedOf(s.staffId)
              const on = s.staffId === pick?.staffId
              return (
                <button
                  key={s.staffId}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setPicked(s.staffId)
                    setFailed(null)
                  }}
                  className="flex min-h-14 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-4 py-2 text-left font-sans text-inherit outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-tint"
                >
                  <Avatar name={s.name ?? ''} personId={s.staffId} personKind="staff" size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-phone-subhead leading-5 font-semibold text-text-primary">{s.name}</span>
                    <span className="block text-phone-footnote leading-4.5 text-text-secondary">{freeLine(s, asked ? atClock(asked, tz) : undefined)}</span>
                  </span>
                  <Check aria-hidden="true" className={cn('h-5.5 w-5.5 flex-none text-tint', !on && 'invisible')} />
                </button>
              )
            })}
          </fieldset>
        </Group>
      ) : (
        <EmptyLine>{noneFree(free.data.period.periodName)}</EmptyLine>
      )}
    </>,
    <TaskCommit
      outcome={notSent ?? (phone || !pick ? undefined : waiting ? `Waiting for ${firstName(pick.name ?? '')}` : pick.name)}
      footnote={failLine ? undefined : 'always'}
      failed={failLine}
      wayOut={{ label: 'Cancel', onPress: leave }}
      quiet={{ label: waiting ? 'Ask again' : 'Ask', onPress: () => run('ask'), enabled: online && !!pick }}
      commit={{ label: retry ? 'Try again' : 'Assign', onPress: () => run(retry ?? 'assign'), enabled: online && !!pick }}
      busy={busy ? 'Saving…' : undefined}
    />,
  )
}

function Group({ title, foot, lined, children }: { title: string; foot?: string; lined?: boolean; children: ReactNode }) {
  return (
    <section className="mb-6 flex flex-col gap-2" aria-label={title}>
      <h2 className="title-2 m-0 px-1 tracking-normal text-text-primary">{title}</h2>
      <div className={cn('overflow-hidden rounded-xl bg-background-secondary', lined && '[&>*+*]:border-t [&>*+*]:border-solid [&>*+*]:border-separator')}>{children}</div>
      {foot ? <p className="m-0 px-1 text-xs leading-4 text-text-tertiary">{foot}</p> : null}
    </section>
  )
}

function Row({ lead, title, sub, to }: { lead: ReactNode; title: string; sub?: string; to: string }) {
  return (
    <Link to={to as never} className="flex w-full cursor-pointer items-start gap-3 px-4 py-2 text-left font-sans no-underline text-inherit outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-tint [&>:first-child]:mt-0.5">
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block text-phone-subhead leading-5 font-semibold text-text-primary">{title}</span>
        {sub ? <span className="block text-phone-footnote leading-4.5 text-text-secondary">{sub}</span> : null}
      </span>
    </Link>
  )
}
