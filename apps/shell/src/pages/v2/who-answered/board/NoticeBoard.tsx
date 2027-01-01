/**
 * The notice board (design notices/board): what is scheduled, live, drafted and
 * taken down, and for the chosen notice who read it and the paper they read.
 * For leaders and the office.
 */
import { useMemo, useState } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { Megaphone } from 'lucide-react'
import type { NoticeResponseDto } from '@aibrains/shared-types'
import { useNoticeReceipts, useNotices, usePeopleGroups } from '@edforge/api-client/hooks'
import { formatSchoolDate } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { Button, EmptyState, ErrorState, NoAccess, OfflineBanner, Skeleton, cn, useConversationDevice } from '@edforge/ui'
import { SchoolLine } from '../../../../components/layout/SchoolLine'
import { placeHref, v2Role } from '../../../../config/nav-v2'
import { useSettings } from '../../../../lib/shell-context'
import { useAppStore } from '../../../../stores/app.store'
import { useAuthStore } from '../../../../stores/auth.store'
import { PageTitle } from '../../PageTitle'
import { audienceLabel, grouped, groupOf, when, type GroupNames } from './model'
import { NoticeDetail } from './NoticeDetail'

const MANAGERS = new Set(['admin', 'principal', 'vice-principal', 'staff'])

export function NoticeBoard({ sendId }: { sendId: string | null }) {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const zone = useSettings().timezone
  const device = useConversationDevice()
  const phone = device === 'phone'
  const role = v2Role(user, schoolId)
  const manages = !!role && MANAGERS.has(role)
  const notices = useNotices(schoolId, { view: 'manage', canRead: manages })
  const saved = usePeopleGroups(schoolId, { canRead: manages })
  const groupNames = useMemo(() => new Map((saved.data?.items ?? []).map((g) => [g.groupId, g.name])), [saved.data])
  const [now] = useState(() => Date.now())
  const { history } = useRouter()

  useFramePage()
  const messages = role ? placeHref('messages', role) : null
  const pushed = phone && sendId !== null
  const items = useMemo(() => notices.data?.items ?? [], [notices.data])
  const groups = useMemo(() => grouped(items, now), [items, now])
  const ready = manages && notices.state === 'ready'
  const canWrite = ready && items.length > 0
  const compose = role ? placeHref('send-to-families/notice', role) : null
  useDockPlace(
    device === 'desktop'
      ? null
      : {
          shape: 'list',
          kind: 'Notice and form',
          places: false,
          jobs:
            !pushed && canWrite && compose
              ? { 'New notice': { onPress: () => history.push(compose), icon: Megaphone, phoneGlyph: true, drawn: true } }
              : undefined,
          back: pushed ? { label: 'Notices', onPress: () => history.push('/messages/sent/all') } : messages ? { label: 'Messages', href: '/messages' } : { label: 'Today', href: '/home' },
        },
  )

  if (!schoolId || !role) return null

  const open = sendId ? items.find((n) => n.noticeId === sendId) : phone ? undefined : (groups.find((g) => g.group === 'live') ?? groups[0])?.rows[0]
  const write = (label: string) =>
    compose ? (
      <Button variant="filled" className="[&_svg]:size-5 touch:text-base touch:leading-5.5" onClick={() => history.push(compose)}>
        <Megaphone aria-hidden="true" className="h-5 w-5" />
        {label}
      </Button>
    ) : undefined
  // Off desktop the dock carries it, as the frame draws it.
  const newNotice = canWrite && device === 'desktop' ? write('New notice') : undefined

  let body
  if (!manages) {
    body = <NoAccess title="You can’t open the notice board" who="Only office staff and the school’s leaders manage notices." />
  } else if (notices.state === 'off') {
    body = <EmptyState title="This school doesn’t post notices in EdForge." description="An organization admin can turn the notice board on in Settings." />
  } else if (notices.state === 'refused') {
    body = <NoAccess title="You can’t open the notice board" who="Only office staff and the school’s leaders manage notices." />
  } else if (notices.state === 'failed' || notices.state === 'missing') {
    body = <ErrorState title="Couldn't load notices" onRetry={notices.refetch} />
  } else if (notices.state === 'loading') {
    body = (
      <div aria-busy="true" className="grid gap-7 lg:grid-cols-[340px_minmax(0,1fr)]">
        <p role="status" className="sr-only">Loading notices…</p>
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl phone:hidden" />
      </div>
    )
  } else if (pushed) {
    body = open ? (
      <NoticeDetail key={open.noticeId} schoolId={schoolId} notice={open} now={now} zone={zone} compose={compose} groups={groupNames} pushed />
    ) : (
      <EmptyState title="This notice isn’t on the board" description="It may have been removed. Go back to Notices to see what is there." />
    )
  } else if (items.length === 0 && !notices.stale) {
    body = (
      <div className={cn('grid items-center gap-5', !phone && 'md:grid-cols-[minmax(0,420px)_minmax(0,1fr)] md:gap-8')}>
        {/* The frame's faint sheet of paper: a picture of a notice, saying nothing. */}
        <div aria-hidden="true" className="sp-notice sp-faint opacity-55 dark:[filter:var(--paper-night)]">
          <div className="sp-nb">
            {['w-[30%]', 'w-[70%]', 'w-[96%]', 'w-[88%]', 'w-[60%]'].map((width, i) => (
              <span key={width} className={cn(i === 1 ? 'sp-ghost sp-ghost-t' : 'sp-ghost', width)} />
            ))}
          </div>
        </div>
        <div>
          <h2 className="ef-display m-0 mb-1.5 text-2xl leading-7.5 font-[650]">No notices yet</h2>
          <p className="m-0 mb-3.5 max-w-[46ch] text-phone-subhead leading-5.5 text-text-secondary">
            A notice goes to the whole school, the staff, or the families of some grades, classrooms or a saved group. Families get it in Messages with a push, and you see who has read it.
          </p>
          {write('Write the first notice')}
        </div>
      </div>
    )
  } else {
    const list = <NoticeList groupNames={groupNames} phone={phone} schoolId={schoolId} groups={groups} openId={open?.noticeId} now={now} zone={zone} />
    body = (
      <>
        {notices.stale && <p role="status" className="mb-4 text-sm leading-5 text-state-warning-fg">Couldn’t refresh. These notices may be out of date.</p>}
        {phone ? (
          list
        ) : (
          <div className="grid items-start gap-5 md:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] md:gap-4 xl:grid-cols-[360px_minmax(0,1fr)] xl:gap-5">
            {list}
            {open ? (
              <NoticeDetail key={open.noticeId} schoolId={schoolId} notice={open} now={now} zone={zone} compose={compose} groups={groupNames} />
            ) : (
              <EmptyState title="This notice isn’t on the board" description="Choose another from the list." />
            )}
          </div>
        )}
        {notices.data?.partial && <p className="mt-3 text-sm text-text-secondary">Older notices aren’t listed here.</p>}
      </>
    )
  }

  return (
    <>
      {pushed ? null : phone ? (
        // The frame draws no title on a phone yet, so the page draws it and the school under it.
        <div className="pt-2 pb-3">
          <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">Notices</h1>
          <SchoolLine />
        </div>
      ) : (
        // The title takes the row up to the button, as drawn.
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <PageTitle title="Notices" />
          </div>
          <div className="pt-2">{newNotice}</div>
        </div>
      )}
      <div data-page-offline="" className="contents">
        <OfflineBanner className="mb-5" />
      </div>
      {body}
    </>
  )
}

function NoticeList({ groupNames, phone, schoolId, groups, openId, now, zone }: { groupNames: GroupNames; phone: boolean; schoolId: string; groups: ReturnType<typeof grouped>; openId: string | undefined; now: number; zone: string }) {
  return (
    <nav aria-label="Notices" className={cn('min-w-0', !phone && 'rounded-2xl bg-background-secondary pt-1.5 pb-2 shadow-raised dark:border-[0.5px] dark:border-separator dark:shadow-none')}>
      {groups.map((g) => (
        <section key={g.group}>
          <h2 className="mx-4 mt-3 mb-1 text-phone-footnote leading-4.5 font-semibold text-text-secondary">{g.title}</h2>
          <ul className={cn('m-0 list-none p-0', phone && 'overflow-hidden rounded-2xl bg-background-secondary')}>
            {g.rows.map((n) => (
              <li key={n.noticeId} className="relative before:absolute before:top-0 before:right-0 before:left-4 before:h-[0.5px] before:bg-separator first:before:hidden">
                <Row groupNames={groupNames} schoolId={schoolId} notice={n} open={n.noticeId === openId} now={now} zone={zone} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}

function Row({ groupNames, schoolId, notice: n, open, now, zone }: { groupNames: GroupNames; schoolId: string; notice: NoticeResponseDto; open: boolean; now: number; zone: string }) {
  const group = groupOf(n, now)
  // The counts are each live notice's own receipts; a read that fails or is under way shows none.
  const receipts = useNoticeReceipts(schoolId, n.noticeId, { canRead: group === 'live' })
  const reads = group === 'live' && receipts.state === 'ready' ? receipts.data : undefined
  const stamp =
    group === 'live' && n.publishAt
      ? when(n.publishAt, now, zone)
      : group === 'draft'
        ? `Saved ${formatSchoolDate(n.updatedAt, 'monthDay', { timeZone: zone })}`
        : group === 'down'
          ? `${n.status === 'withdrawn' ? 'Taken down' : 'Ended'} ${formatSchoolDate(n.status === 'withdrawn' ? n.updatedAt : n.expiresAt, 'monthDay', { timeZone: zone })}`
          : ''
  const line = reads
    ? n.requiresAck
      ? `${reads.readCount} read · ${reads.acknowledgedCount} acknowledged`
      : `${reads.readCount} read`
    : group === 'scheduled' && n.publishAt
      ? `Goes live ${when(n.publishAt, now, zone)}`
      : ''
  return (
    <Link
      to={'/messages/sent/$sendId' as never}
      params={{ sendId: n.noticeId } as never}
      search={{ view: 'notice-board' } as never}
      aria-current={open ? 'true' : undefined}
      data-clarity-mask="true"
      className={cn('flex min-h-14 flex-col gap-0.5 px-4 py-2.5 text-text-primary no-underline', open && 'bg-background-tertiary')}
    >
      <span className="flex items-baseline gap-2">
        <b className="min-w-0 flex-1 text-phone-subhead leading-5.25 font-semibold">{n.title}</b>
        {stamp && <span className="flex-none text-xs leading-4 text-text-secondary">{stamp}</span>}
      </span>
      <span className="text-phone-footnote leading-4.5 text-text-secondary">{audienceLabel(n, groupNames)}</span>
      {line && <span className="text-phone-footnote leading-4.5 tabular-nums">{line}</span>}
    </Link>
  )
}
