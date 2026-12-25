/**
 * One notice on the board: take down or edit it, who read it and when, and the
 * circular as families see it.
 */
import { useMemo } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Clock } from 'lucide-react'
import type { NoticeReceiptsDto, NoticeResponseDto } from '@aibrains/shared-types'
import { useNoticeReceipts, useUpdateNotice } from '@edforge/api-client/hooks'
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import { Button, NoticeCircular, Skeleton, useConfirm, useHigToast, useOnlineStatus, cn } from '@edforge/ui'
import { audienceLabel, byRole, forLine, groupOf, ribbon, when } from './model'
import { useBrand } from './useBrand'

const card = 'rounded-2xl border-[0.5px] border-separator bg-background-secondary'
const heading = 'm-0 mb-2 text-phone-footnote font-semibold text-text-secondary'

export function NoticeDetail({ schoolId, notice: n, now, zone, compose, pushed }: {
  schoolId: string
  notice: NoticeResponseDto
  now: number
  zone: string
  /** Where notices are written; null while that page isn't here. */
  compose: string | null
  /** The phone's own screen for one notice. */
  pushed?: boolean
}) {
  const group = groupOf(n, now)
  const sent = group === 'live' || (group === 'down' && !!n.publishAt)
  const receipts = useNoticeReceipts(schoolId, n.noticeId, { canRead: sent })
  const brand = useBrand(schoolId)
  const update = useUpdateNotice(schoolId, n.noticeId)
  const online = useOnlineStatus()
  const toast = useHigToast()
  const { history } = useRouter()
  const { confirm, sheet } = useConfirm()
  const school = brand?.brand.name.en ?? 'the school'
  const onBoard = group === 'live' || group === 'scheduled'
  const editable = compose && (onBoard || group === 'draft')

  const takeDown = async () => {
    const ok = await confirm({
      tier: 2,
      title: 'Take down this notice?',
      body: group === 'scheduled' ? 'It won’t go out. It can’t be put back on the board.' : 'People stop seeing it. It can’t be put back on the board.',
      confirmLabel: 'Take down',
    })
    if (!ok) return
    update.mutate(
      { action: 'withdraw', version: n.version },
      {
        onSuccess: () => toast({ message: 'Notice taken down.' }),
        onError: () => toast({ message: 'Couldn’t take the notice down. It is still on the board.' }),
      },
    )
  }

  const Title = pushed ? 'h1' : 'h2'
  const published = n.publishAt ?? n.createdAt
  const line =
    group === 'draft'
      ? `Draft, saved ${when(n.updatedAt, now, zone)}`
      : group === 'scheduled'
        ? `Scheduled for ${when(published, now, zone)}`
        : group === 'down'
          ? `${n.status === 'withdrawn' ? 'Taken down' : 'Ended'} ${when(n.status === 'withdrawn' ? n.updatedAt : (n.expiresAt ?? n.updatedAt), now, zone)}`
          : `Published ${when(published, now, zone)}`

  return (
    <section aria-label={n.title} data-clarity-mask="true" className={cn('min-w-0', !pushed && cn(card, 'p-5'))}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Title className={cn('ef-display m-0 font-[650]', pushed ? 'text-2xl leading-7.5' : 'text-xl leading-7')}>{n.title}</Title>
          <p className="m-0 text-sm leading-5 text-text-secondary">{`${line} · ${audienceLabel(n)}`}</p>
        </div>
        <div className="flex flex-none items-center gap-2">
          {editable && (
            <Button variant="plain" onClick={() => history.push(`${compose}${compose.includes('?') ? '&' : '?'}notice=${encodeURIComponent(n.noticeId)}`)}>
              Edit
            </Button>
          )}
          {onBoard && (
            <Button variant="danger-text" onClick={() => void takeDown()} disabled={!online || update.isPending}>
              Take down
            </Button>
          )}
        </div>
      </div>
      {sheet}
      {sent && <Receipts notice={n} receipts={receipts} now={now} />}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
        {brand ? (
          <NoticeCircular
            brand={brand.brand}
            kind="Notice"
            date={formatSchoolDate(group === 'draft' ? n.updatedAt : published, 'long', { timeZone: zone })}
            title={n.title}
            body={n.body}
            forLine={forLine(n, school)}
            label="The notice as readers see it"
            crestLabel={`${school} logo`}
          />
        ) : (
          <p className="m-0 text-sm leading-6 whitespace-pre-line">{n.body}</p>
        )}
        {group === 'scheduled' && (
          <div className="flex items-start gap-2.5 text-sm leading-5">
            <Clock aria-hidden="true" className="h-5 w-5 flex-none text-text-secondary" />
            <span>
              Goes live <b className="font-semibold">{when(published, now, zone)}</b>. No one can read it before.
            </span>
          </div>
        )}
        {sent && receipts.state === 'ready' && receipts.data && (
          <div>
            <h3 className={heading}>Who read it</h3>
            <ul className="m-0 list-none p-0">
              {byRole(n.audience, receipts.data.items).map((r) => (
                <li key={r.label} className="flex items-baseline justify-between gap-3 border-t-[0.5px] border-separator py-2.5 text-sm first:border-t-0">
                  <span className="font-semibold">{r.label}</span>
                  <span className="text-right text-text-secondary">{n.requiresAck ? `${r.read} read · ${r.acknowledged} acknowledged` : `${r.read} read`}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}

function Receipts({ notice: n, receipts, now }: { notice: NoticeResponseDto; receipts: ReturnType<typeof useNoticeReceipts>; now: number }) {
  const data: NoticeReceiptsDto | undefined = receipts.data
  const asOf = useMemo(() => (data ? formatSchoolTime(new Date()) : null), [data])
  let body
  if (receipts.state === 'loading') {
    body = <Skeleton className="h-12 rounded-xl" />
  } else if (receipts.state !== 'ready' || !data) {
    // Never a count of nothing: a failed or refused read says so.
    body = (
      <p className="m-0 text-sm text-text-secondary">
        Couldn’t load who read it.{' '}
        <button type="button" className="border-0 bg-transparent p-0 font-semibold text-[inherit] underline" onClick={receipts.refetch}>
          Try again
        </button>
      </p>
    )
  } else {
    const ticks = n.publishAt ? ribbon(n.publishAt, data.items, now) : []
    body = (
      <>
        <p className="m-0 text-base leading-6">
          <b className="font-semibold">
            {n.requiresAck ? `${data.readCount} read it, ${data.acknowledgedCount} acknowledged.` : `${data.readCount} ${data.readCount === 1 ? 'has' : 'have'} read it.`}
          </b>{' '}
          {!n.requiresAck && 'It doesn’t ask for acknowledgement.'}
          {n.audience === 'families' && n.audienceStudentCount ? ` Sent to the families of ${n.audienceStudentCount} ${n.audienceStudentCount === 1 ? 'student' : 'students'}.` : ''}
        </p>
        {ticks.length > 0 && (
          <>
            <div role="img" aria-label={`${data.readCount} reads since it was published`} className="relative mt-3 h-7 border-b-[0.5px] border-separator">
              {ticks.map((t, i) => (
                <span key={i} className={cn('absolute bottom-0 w-0.5 rounded-full', t.acknowledged ? 'h-6 bg-state-success-fg' : 'h-4 bg-text-tertiary')} style={{ left: `${t.at}%` }} />
              ))}
            </div>
            <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-text-secondary">
              <span>Published</span>
              <span>Now</span>
            </div>
            {n.requiresAck && <p className="m-0 mt-1 text-xs text-text-secondary">Tall marks are read and acknowledged; short marks are read.</p>}
          </>
        )}
        {(receipts.stale || asOf) && (
          <p role="status" className={cn('m-0 mt-2 text-xs', receipts.stale ? 'text-state-warning-fg' : 'text-text-secondary')}>
            {receipts.stale ? `Couldn’t refresh. As of ${asOf}.` : `As of ${asOf}`}
          </p>
        )}
      </>
    )
  }
  return (
    <section aria-label="Receipts" className="mb-5">
      <h3 className={heading}>Receipts</h3>
      {body}
    </section>
  )
}
