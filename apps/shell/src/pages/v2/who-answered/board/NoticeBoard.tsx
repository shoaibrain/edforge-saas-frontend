/**
 * The notice board (design notices/board): what is scheduled, live, drafted and
 * taken down, and for the chosen notice who read it and the paper they read.
 * For leaders and the office.
 */
import { useMemo, useState } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { Megaphone } from 'lucide-react'
import type { NoticeResponseDto } from '@aibrains/shared-types'
import { useNotices } from '@edforge/api-client/hooks'
import { formatSchoolDate } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { Button, EmptyState, ErrorState, NoAccess, OfflineBanner, Skeleton, cn, useConversationDevice } from '@edforge/ui'
import { SchoolLine } from '../../../../components/layout/SchoolLine'
import { placeHref, v2Role } from '../../../../config/nav-v2'
import { useSettings } from '../../../../lib/shell-context'
import { useAppStore } from '../../../../stores/app.store'
import { useAuthStore } from '../../../../stores/auth.store'
import { PageTitle } from '../../PageTitle'
import { audienceLabel, grouped, groupOf, when } from './model'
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
  const [now] = useState(() => Date.now())
  const { history } = useRouter()

  useFramePage()
  const messages = role ? placeHref('messages', role) : null
  const pushed = phone && sendId !== null
  useDockPlace(
    device === 'desktop'
      ? null
      : {
          shape: 'list',
          kind: 'Notice and form',
          places: false,
          back: pushed ? { label: 'Notices', href: '/messages/sent/all' } : messages ? { label: 'Messages', href: messages } : { label: 'Today', href: '/home' },
        },
  )

  const items = useMemo(() => notices.data?.items ?? [], [notices.data])
  const groups = useMemo(() => grouped(items, now), [items, now])
  if (!schoolId || !role) return null

  const compose = placeHref('send-to-families/notice', role)
  const ready = manages && notices.state === 'ready'
  const open = sendId ? items.find((n) => n.noticeId === sendId) : phone ? undefined : (groups.find((g) => g.group === 'live') ?? groups[0])?.rows[0]
  const write = (label: string) =>
    compose ? (
      <Button variant="filled" onClick={() => history.push(compose)}>
        <Megaphone aria-hidden="true" className="h-4.5 w-4.5" />
        {label}
      </Button>
    ) : undefined
  const newNotice = ready && items.length > 0 ? write('New notice') : undefined

  let body
  if (!manages) {
    body = <NoAccess title="You can’t open the notice board" who="Only office staff and the school’s leaders manage notices." />
  } else if (notices.state === 'off') {
    body = <EmptyState title="This school doesn’t post notices in EdForge." description="An organization admin can turn the notice board on in Settings." />
  } else if (notices.state === 'refused') {
    body = <NoAccess title="You can’t open the notice board" who="Only office staff and the school’s leaders manage notices." />
  } else if (notices.state === 'failed' || notices.state === 'missing') {
    body = <ErrorState title="Couldn’t load notices" onRetry={notices.refetch} />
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
      <NoticeDetail key={open.noticeId} schoolId={schoolId} notice={open} now={now} zone={zone} compose={compose} pushed />
    ) : (
      <EmptyState title="This notice isn’t on the board" description="It may have been removed. Go back to Notices to see what is there." />
    )
  } else if (items.length === 0 && !notices.stale) {
    body = (
      <EmptyState
        icon={<Megaphone />}
        title="No notices yet"
        description="A notice goes to the whole school, the staff, or the families of some grades, classrooms or a saved group. Families get it in Messages, and you see who has read it."
        action={write('Write the first notice')}
      />
    )
  } else {
    const list = <NoticeList groups={groups} openId={open?.noticeId} now={now} zone={zone} />
    body = (
      <>
        {notices.stale && <p role="status" className="mb-4 text-sm leading-5 text-state-warning-fg">Couldn’t refresh. These notices may be out of date.</p>}
        {phone ? (
          list
        ) : (
          <div className="grid items-start gap-7 md:grid-cols-[minmax(240px,340px)_minmax(0,1fr)]">
            {list}
            {open ? (
              <NoticeDetail key={open.noticeId} schoolId={schoolId} notice={open} now={now} zone={zone} compose={compose} />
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
        <div className="flex items-start justify-between gap-3 pb-3">
          <div>
            <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">Notices</h1>
            <SchoolLine />
          </div>
          {newNotice}
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <PageTitle title="Notices" />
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

function NoticeList({ groups, openId, now, zone }: { groups: ReturnType<typeof grouped>; openId: string | undefined; now: number; zone: string }) {
  return (
    <nav aria-label="Notices" className="min-w-0">
      {groups.map((g) => (
        <section key={g.group} className="mb-5">
          <h2 className="m-0 mb-1.5 px-3 text-phone-footnote font-semibold text-text-secondary">{g.title}</h2>
          <ul className="m-0 list-none overflow-hidden rounded-2xl border-[0.5px] border-separator bg-background-secondary p-0">
            {g.rows.map((n) => (
              <li key={n.noticeId} className="border-t-[0.5px] border-separator first:border-t-0">
                <Row notice={n} open={n.noticeId === openId} now={now} zone={zone} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}

function Row({ notice: n, open, now, zone }: { notice: NoticeResponseDto; open: boolean; now: number; zone: string }) {
  const group = groupOf(n, now)
  const stamp =
    group === 'live' && n.publishAt
      ? when(n.publishAt, now, zone)
      : group === 'draft'
        ? `Saved ${formatSchoolDate(n.updatedAt, 'monthDay', { timeZone: zone })}`
        : group === 'down'
          ? `${n.status === 'withdrawn' ? 'Taken down' : 'Ended'} ${formatSchoolDate(n.status === 'withdrawn' ? n.updatedAt : n.expiresAt, 'monthDay', { timeZone: zone })}`
          : ''
  return (
    <Link
      to={'/messages/sent/$sendId' as never}
      params={{ sendId: n.noticeId } as never}
      search={{ view: 'notice-board' } as never}
      aria-current={open ? 'true' : undefined}
      data-clarity-mask="true"
      className={cn('block px-3.5 py-3 no-underline text-text-primary', open && 'bg-surface-secondary')}
    >
      <span className="flex items-baseline justify-between gap-3">
        <b className="min-w-0 text-base leading-6 font-semibold">{n.title}</b>
        {stamp && <span className="flex-none text-xs text-text-secondary">{stamp}</span>}
      </span>
      <span className="mt-0.5 block text-sm leading-5 text-text-secondary">{audienceLabel(n)}</span>
      {group === 'scheduled' && n.publishAt && <span className="block text-sm leading-5 text-text-secondary">{`Goes live ${when(n.publishAt, now, zone)}`}</span>}
    </Link>
  )
}
