/**
 * Family forms (design forms/list, /messages/sent): which forms are out and until
 * when families can answer. Leaders and office staff see every form and make new
 * ones; a teacher sees the forms that reach their own classes. The list read
 * carries no answer counts, so none are shown: a row opens Who answered.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { ChevronRight, ClipboardCheck, Plus } from 'lucide-react'
import type { GuardianFormResponseDto } from '@aibrains/shared-types'
import { useForms, useSectionsSummary } from '@edforge/api-client/hooks'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { Button, EmptyState, ErrorState, NoAccess, OfflineLine, Skeleton, useConversationDevice, useOnlineStatus } from '@edforge/ui'
import { SchoolLine } from '../../../../components/layout/SchoolLine'
import { placeHref, v2Role } from '../../../../config/nav-v2'
import { useSettings } from '../../../../lib/shell-context'
import { useAppStore } from '../../../../stores/app.store'
import { useAuthStore } from '../../../../stores/auth.store'
import { useSchoolChoices } from '../../../../hooks/useSchoolChoices'
import { PageTitle } from '../../PageTitle'
import { useFormsCrumb } from './useFormsCrumb'
import { forClasses, grouped, whenLine, whoFor } from './model'

const MAKERS = new Set(['admin', 'principal', 'vice-principal', 'staff'])
/** How far back the list reads. */
const DAYS = 90

export function FormsList() {
  useFramePage()
  useFormsCrumb()
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const zone = useSettings().timezone
  const role = v2Role(user, schoolId)
  const makes = !!role && MAKERS.has(role)
  const teacher = role === 'teacher'
  const reads = makes || teacher
  const device = useConversationDevice()
  const phone = device === 'phone'
  const { history } = useRouter()
  const switches = useFeatureSwitches()
  const [from] = useState(() => {
    const d = new Date(`${schoolToday(zone)}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() - DAYS)
    return d.toISOString().slice(0, 10)
  })
  const forms = useForms(schoolId, { from, canRead: reads })
  // Room names for everyone, and which rooms are a teacher's own.
  const rooms = useSectionsSummary(schoolId, teacher ? { mine: true } : {}, { canRead: reads })

  const start = makes ? () => history.push('/messages/send?view=form') : undefined
  const messages = role ? placeHref('messages', role) : null
  const schoolName = useSchoolChoices().activeSchool?.name
  // Offline, the list is from the last moment there was a connection, and nothing can be made.
  const online = useOnlineStatus()
  const [lastOnline, setLastOnline] = useState(() => new Date())
  useEffect(() => {
    if (!online) return
    setLastOnline(new Date())
    const tick = setInterval(() => setLastOnline(new Date()), 30_000)
    return () => clearInterval(tick)
  }, [online])
  const off = switches.status !== 'loading' && !switches.isOn('acadGuardianForms')
  const state = forms.state === 'off' || off ? 'off' : forms.state === 'ready' && teacher && rooms.state !== 'ready' ? rooms.state : forms.state
  const all = forms.data?.items ?? []
  const items = teacher ? forClasses(all, rooms.data?.items ?? []) : all
  const names = new Map((rooms.data?.items ?? []).map((s) => [s.sectionId, s.sectionName ?? s.sectionNumber]))
  const canMake = !!start && state === 'ready' && items.length > 0

  useDockPlace(
    device === 'desktop'
      ? null
      : {
          shape: 'list',
          kind: 'Notice and form',
          places: false,
          jobs: canMake ? { 'Make a form': { onPress: start, icon: Plus, phoneGlyph: true, drawn: true, enabled: online } } : undefined,
          back: messages ? { label: 'Messages', href: '/messages' } : { label: 'Today', href: '/home' },
        },
  )

  if (!schoolId || !role) return null

  let body: ReactNode
  if (!reads) body = <NoAccess title="You can’t open family forms" who="School leaders and office staff send forms; teachers read the answers for their classes." />
  else if (state === 'off') body = <p className="m-0 max-w-140 rounded-xl bg-background-secondary px-5 py-4.5 text-phone-subhead leading-5.5 text-text-secondary">Family forms aren’t used at {schoolName ?? 'this school'}.</p>
  else if (state === 'refused') body = <NoAccess title="You can’t open family forms" who="Your role can’t read this school’s forms." />
  else if (state === 'failed' || state === 'missing') body = (
    <div className="pt-6">
      <ErrorState title="Couldn't load the forms" onRetry={() => { void forms.refetch(); if (teacher) void rooms.refetch() }} />
    </div>
  )
  else if (state !== 'ready') {
    body = (
      <div aria-busy="true" className="max-w-190">
        <p role="status" className="sr-only">Loading forms…</p>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    )
  } else if (items.length === 0 && !forms.stale) {
    body = teacher ? (
      <EmptyState icon={<ClipboardCheck aria-hidden="true" />} title="No forms for your classes yet" description="When the office or a leader sends one to families of your classes, you can read who has answered here." />
    ) : (
      <EmptyState
        icon={<ClipboardCheck aria-hidden="true" />}
        title="No forms yet"
        description="Send families a permission slip or a short survey. They answer on their phones, and you see who has answered and who hasn’t."
        action={start ? <Button variant="filled" className="touch:text-base [&_svg]:size-5" onClick={start}><Plus aria-hidden="true" />Make a form</Button> : undefined}
      />
    )
  } else {
    body = (
      <div className="max-w-190">
        {forms.stale && <p role="status" className="mt-0 mb-4 text-sm leading-5 text-state-warning-fg">Couldn’t refresh. These forms may be out of date.</p>}
        {grouped(items).map((g) => (
          <section key={g.group} className="mb-6">
            <h2 className="mx-4 mt-0 mb-1.5 text-phone-footnote leading-4.5 font-semibold text-text-secondary">{g.title}</h2>
            <ul className="m-0 list-none overflow-hidden rounded-xl bg-background-secondary p-0">
              {g.rows.map((f) => (
                <li key={f.formId}>
                  <Row form={f} who={whoFor(f, (id) => names.get(id))} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    )
  }

  const action = canMake && device === 'desktop' ? <Button variant="filled" className="[&_svg]:size-5" onClick={start} disabled={!online}><Plus aria-hidden="true" />Make a form</Button> : undefined
  const sub = state === 'ready' && items.length > 0 ? (teacher ? 'Sent to families of your classes' : 'Permission slips and surveys') : null

  return (
    <>
      {phone ? (
        <div className="pt-2 pb-3">
          <h1 className="ef-display m-0 text-3xl leading-9 font-[650]">Family forms</h1>
          <div className="mt-4">
            <SchoolLine />
          </div>
          {sub && <p className="mt-1 mb-0 text-phone-subhead leading-5.5 text-text-secondary">{sub}</p>}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <PageTitle title="Family forms" line={sub} />
          {action}
        </div>
      )}
      {!online && (
        <div data-page-offline="" className="mb-3">
          <OfflineLine asOf={formatSchoolTime(lastOnline, { timeZone: zone })} offline savesHere={false} note="you can’t make changes until you’re back online" />
        </div>
      )}
      {body}
    </>
  )
}

function Row({ form: f, who }: { form: GuardianFormResponseDto; who: string }) {
  const draft = f.status === 'draft'
  return (
    <Link
      to={(draft ? '/messages/send' : '/messages/sent/$sendId') as never}
      {...(draft ? {} : { params: { sendId: f.formId } as never })}
      search={(draft ? { view: 'form', form: f.formId } : {}) as never}
      data-clarity-mask="true"
      className="flex min-h-14 items-center gap-3 px-4 py-2 text-text-primary no-underline"
    >
      <span className="min-w-0 flex-1">
        <b className="block text-base leading-5.5 font-medium">{f.title}</b>
        <span className="block text-phone-footnote leading-4.5 text-text-secondary">{`${who} · ${whenLine(f)}`}</span>
      </span>
      <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
    </Link>
  )
}
