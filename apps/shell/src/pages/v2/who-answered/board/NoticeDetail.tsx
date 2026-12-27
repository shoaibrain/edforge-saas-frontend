/**
 * One notice on the board: take down or edit it, who read it and when, and the
 * circular as families see it.
 */
import { useMemo } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Clock, Pencil } from 'lucide-react'
import type { NoticeReceiptsDto, NoticeResponseDto } from '@aibrains/shared-types'
import { useNoticeReceipts, useUpdateNotice } from '@edforge/api-client/hooks'
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import { Button, ErrorState, NoticeCircular, Skeleton, useConfirm, useHigToast, useOnlineStatus, cn } from '@edforge/ui'
import { audienceLabel, byRole, forLine, getsLine, groupOf, halfWithin, ribbon, when, type GroupNames } from './model'
import { useBrand } from './useBrand'

const card = 'rounded-2xl bg-background-secondary shadow-raised dark:border-[0.5px] dark:border-separator dark:shadow-none'
const heading = 'ef-display m-0 mb-0.5 text-lg leading-6.5 font-semibold'
const quiet = 'm-0 mb-1 text-phone-footnote leading-4.5 font-semibold text-text-secondary'

export function NoticeDetail({ schoolId, notice: n, now, zone, compose, pushed, groups }: {
  schoolId: string
  notice: NoticeResponseDto
  now: number
  zone: string
  /** Where notices are written; null while that page isn't here. */
  compose: string | null
  /** The phone's own screen for one notice. */
  pushed?: boolean
  groups?: GroupNames
}) {
  const group = groupOf(n, now)
  const sent = group === 'live' || (group === 'down' && !!n.publishAt)
  const receipts = useNoticeReceipts(schoolId, n.noticeId, { canRead: sent })
  const { brand, failed: brandFailed, retry: retryBrand } = useBrand(schoolId)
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
    <section aria-label={n.title} data-clarity-mask="true" className={cn('min-w-0', pushed ? 'pt-6' : cn(card, 'px-5.5 pt-4.5 pb-5.5'))}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-55 flex-1">
          <Title className={cn('ef-display m-0 font-[650]', pushed ? 'text-2xl leading-7.5' : 'text-lg leading-6.5 font-semibold')}>{n.title}</Title>
          <p className="m-0 mt-0.5 text-phone-footnote leading-4.5 text-text-secondary">{`${line} · ${audienceLabel(n, groups)}`}</p>
        </div>
        <div className="flex flex-none items-center gap-1">
          {editable && (
            <Button variant="plain" className="[&_svg]:size-5 touch:text-base touch:leading-5.5" onClick={() => history.push(`${compose}${compose.includes('?') ? '&' : '?'}notice=${encodeURIComponent(n.noticeId)}`)}>
              <Pencil aria-hidden="true" className="h-5 w-5" />
              Edit
            </Button>
          )}
          {onBoard && (
            <Button variant="danger-text" className="touch:text-base touch:leading-5.5" onClick={() => void takeDown()} disabled={!online || update.isPending}>
              Take down
            </Button>
          )}
        </div>
      </div>
      {sheet}
      {sent && <Receipts notice={n} receipts={receipts} now={now} zone={zone} />}
      <div className="mt-5.5 grid items-start gap-7 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-5 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)] xl:gap-7">
        {brand ? (
          <NoticeCircular
            brand={brand.brand}
            kind="Notice"
            date={formatSchoolDate(group === 'draft' ? n.updatedAt : published, 'long', { timeZone: zone })}
            title={n.title}
            body={n.body}
            forLine={forLine(n, school, groups)}
            label="The notice as readers see it"
            crestLabel={`${school} logo`}
          />
        ) : (
          <div>
            {brandFailed && <ErrorState title="Couldn’t load the school’s letterhead" onRetry={retryBrand} />}
            <p className="m-0 text-sm leading-6 whitespace-pre-line">{n.body}</p>
          </div>
        )}
        {group === 'scheduled' && (
          <div>
            <h3 className={quiet}>Receipts</h3>
            <div className="flex items-start gap-3 rounded-[var(--radius-md)] bg-background-tertiary px-4 py-3.5 text-sm leading-5">
              <Clock aria-hidden="true" className="h-5 w-5 flex-none text-text-secondary" />
              <span>
                Goes live <b className="font-semibold">{when(published, now, zone)}</b>. {getsLine(n, groups)} No one can read it before.
              </span>
            </div>
          </div>
        )}
        {sent && receipts.state === 'ready' && receipts.data && (
          <div>
            <h3 className={quiet}>Who read it</h3>
            <ul className="m-0 list-none border-t-[0.5px] border-separator p-0">
              {byRole(n.audience, receipts.data.items).map((r) => (
                <li key={r.label} className="flex items-baseline gap-3 border-b-[0.5px] border-separator py-2.5 text-sm leading-5">
                  <span className="flex-1">{r.label}</span>
                  <span className="text-text-secondary tabular-nums">{n.requiresAck ? `${r.read} read · ${r.acknowledged} acknowledged` : `${r.read} read`}</span>
                </li>
              ))}
            </ul>
            {online && <p className="m-0 mt-2 text-xs leading-4 text-text-secondary">{`As of ${formatSchoolTime(new Date(now), { timeZone: zone })}`}</p>}
          </div>
        )}
      </div>
    </section>
  )
}

function Receipts({ notice: n, receipts, now, zone }: { notice: NoticeResponseDto; receipts: ReturnType<typeof useNoticeReceipts>; now: number; zone: string }) {
  const data: NoticeReceiptsDto | undefined = receipts.data
  const asOf = useMemo(() => (data ? formatSchoolTime(new Date(), { timeZone: zone }) : null), [data, zone])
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
    const pushed = n.audience !== 'staff'
    const within = n.publishAt ? halfWithin(n.publishAt, data.items) : null
    body = (
      <>
        <p className="m-0 mb-3.5 text-phone-subhead leading-5.5 text-text-primary">
          <b className="font-semibold text-text-primary">
            {n.requiresAck ? `${data.readCount} read it, ${data.acknowledgedCount} acknowledged.` : `${data.readCount} ${data.readCount === 1 ? 'has' : 'have'} read it.`}
          </b>{' '}
          {!n.requiresAck && 'It doesn’t ask for acknowledgement.'}
          {n.requiresAck && !pushed && 'Staff notices go to Messages without a push.'}
          {pushed && within !== null ? `Most read it within ${within} minutes of the push.` : ''}
          {n.audience === 'families' && n.audienceStudentCount ? ` Sent to the families of ${n.audienceStudentCount} ${n.audienceStudentCount === 1 ? 'student' : 'students'}.` : ''}
        </p>
        {ticks.length > 0 && n.publishAt && (
          <>
            <div role="img" aria-label={`${data.readCount} reads since it was published, ${data.acknowledgedCount} acknowledged`} className="relative mx-1.5 h-16">
              <span className="absolute right-0 bottom-4.5 left-0 h-px bg-separator" />
              <span className="absolute bottom-3 left-0 h-11 w-0.5 bg-text-secondary" />
              {ticks.map((t, i) => (
                <span key={i} className={cn('absolute bottom-4.75 -ms-px w-0.75 rounded-sm', t.acknowledged ? 'h-6.5 bg-text-primary' : 'h-3.5 bg-text-tertiary')} style={{ left: `${t.at}%` }} />
              ))}
              <span className="absolute bottom-12.5 left-1.5 text-xs leading-4 whitespace-nowrap text-text-secondary">{`${pushed ? 'Push sent' : 'Published'} ${formatSchoolTime(n.publishAt, { timeZone: zone })}`}</span>
              <span className="absolute bottom-0 left-0 text-xs leading-4 text-text-secondary">{formatSchoolTime(n.publishAt, { timeZone: zone })}</span>
              <span className="absolute right-0 bottom-0 text-xs leading-4 text-text-secondary">{`Now, ${formatSchoolTime(new Date(now), { timeZone: zone })}`}</span>
            </div>
            {n.requiresAck && (
              <p className="m-0 mt-2.5 flex flex-wrap gap-4 text-phone-footnote leading-4.5 text-text-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <i aria-hidden="true" className="inline-block h-3 w-0.75 rounded-sm bg-text-tertiary" />
                  Read
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i aria-hidden="true" className="inline-block h-4 w-0.75 rounded-sm bg-text-primary" />
                  Read and acknowledged
                </span>
              </p>
            )}
          </>
        )}
        {receipts.stale && (
          <p role="status" className="m-0 mt-2 text-xs text-state-warning-fg">{`Couldn’t refresh. As of ${asOf}.`}</p>
        )}
      </>
    )
  }
  return (
    <section aria-label="Receipts" className="pb-1">
      <h3 className={heading}>Receipts</h3>
      {body}
    </section>
  )
}
