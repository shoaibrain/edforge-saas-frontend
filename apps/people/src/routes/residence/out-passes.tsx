/**
 * Weekend passes, a view of People › Residence.
 *
 * May this student leave the residence, and who is out now. Asking comes first,
 * then those agreed and those away; late back is the only status colour. The
 * residence head and the organization admin decide, leaders read, everyone else
 * gets nothing.
 */
import { useContext, useMemo, useState } from 'react'
import { Clock, DoorOpen } from 'lucide-react'
import type { ResidentialLeaveResponseDto } from '@aibrains/shared-types'
import { useNavigate } from '@tanstack/react-router'
import { ABACContext, isSampleCapture, useIsTenantAdmin, usePersonas } from '@edforge/abac'
import { useOwnAccount, usePasses, useResidences, useResidenceRooms } from '@edforge/api-client/hooks'
import { useSchoolSettings } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, LoadingState, MobilePageFrame, NoAccess, PageHero, PillSelect, RecordColumns, StatusWord, cn, focusRing, useIsPhone } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess, serverTakesIt } from '../../lib/care-transport/access'
import { groupPasses } from '../../lib/care-transport/passes'
import { PassSheet } from './PassSheet'
import { useRoll } from './useRoll'
import { useHeadTakes } from './useHeadTakes'
import { usePassWords } from './usePassWords'

const HERE = '/people/residence?view=passes'
const ASKED_BY: Readonly<Record<string, string>> = {
  'Katherine Miller': 'Asked by her mother, Paula Miller · 40 minutes ago',
  'Rosa Shepherd': 'Asked by her mother, Carolyn Shepherd · this morning',
}

/** A phone names the page in the shell's bar, the school under it; wider screens draw their own head. */
function Frame({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const phone = useIsPhone()
  if (phone) {
    return (
      <MobilePageFrame chrome="root" title={title} titleDisplay="content" className="bg-transparent">
        {/* The frame already pads the page; the root frame's own 16 px would double it. */}
        <div className="-mx-4 flex flex-col">
          {sub && <p className="mt-0 mb-4 text-phone-subhead leading-5.5 text-text-secondary">{sub}</p>}
          {children}
        </div>
      </MobilePageFrame>
    )
  }
  return (
    <div className="flex w-full flex-col gap-4">
      <PageHero variant="page" title={title} description={sub} descriptionBelow />
      <div className="flex flex-col">{children}</div>
    </div>
  )
}

export default function OutPassesView() {
  const { t } = useTranslation('people')
  useFramePage()
  const schoolId = useActiveSchoolId()
  const user = useContext(ABACContext)?.user
  const account = useOwnAccount(user?.id)
  const staffId = account.data?.staffId
  const admin = useIsTenantAdmin()
  const headTakes = useHeadTakes()
  const residences = useResidences(schoolId)
  const open = useMemo(() => (residences.data ?? []).filter((r) => r.isActive), [residences.data])
  const own = open.find((r) => !!staffId && r.wardenStaffIds?.includes(staffId))
  const [picked, setPicked] = useState<string>()
  const residence = open.find((r) => r.residenceId === picked) ?? own ?? open[0]
  const personas = usePersonas({ warden: !!own })
  const access = rtAccess('care/out-passes', personas)
  const title = t('passes.title')

  const navigate = useNavigate()
  // Drawn as a page reached from the overview: Back in place of the dock's places. A warden starts here.
  const back = () => void navigate({ href: '/people/residence' })
  useDockPlace(access === 'none' ? null : { shape: 'list', kind: 'Residence', back: own && !admin ? undefined : { label: t('care.title'), onPress: back } })
  const page = (body: React.ReactNode) => <Frame title={title}>{body}</Frame>
  if (residences.state === 'loading' || account.state === 'loading') return page(<LoadingState label={t('passes.loading')} size="page" />)
  if (residences.state === 'off') return page(<EmptyState title={t('rooms.off')} />)
  if (residences.state === 'refused' || (residences.state === 'ready' && access === 'none')) {
    return page(<NoAccess page={title} title={t('passes.noAccess')} who={t('rooms.who')} />)
  }
  if (residences.state !== 'ready') return page(<ErrorState title={t('passes.error')} onRetry={() => void residences.refetch()} />)
  if (!residence || !schoolId) return page(<EmptyState title={t('rooms.none')} />)

  return (
    <Passes
      key={residence.residenceId}
      schoolId={schoolId}
      residence={residence}
      others={open.length > 1 ? open : []}
      onResidence={setPicked}
      decides={access === 'act' && (admin || !!(staffId && residence.wardenStaffIds?.includes(staffId)))}
      // Out and back are the residence head's; yes or no too once the school has that switched on.
      agrees={access === 'act' && serverTakesIt(admin, personas, headTakes)}
    />
  )
}

interface PassesProps {
  schoolId: string
  residence: { residenceId: string; name: string }
  others: readonly { residenceId: string; name: string }[]
  onResidence: (residenceId: string) => void
  decides: boolean
  agrees: boolean
}

function Passes({ schoolId, residence, others, onResidence, decides, agrees }: PassesProps) {
  const { t } = useTranslation('people')
  const read = usePasses(schoolId, {})
  const rooms = useResidenceRooms(schoolId, residence.residenceId)
  const students = useRoll(schoolId)
  const timeZone = useSchoolSettings()?.timezone
  const words = usePassWords(timeZone)
  const [open, setOpen] = useState<ResidentialLeaveResponseDto>()

  const groups = useMemo(() => groupPasses(read.data ?? [], residence.residenceId), [read.data, residence.residenceId])
  const roomOf = (studentId: string) => rooms.data?.rooms.find((r) => r.beds.some((b) => b.studentId === studentId))?.name

  const user = useContext(ABACContext)?.user
  const sample = isSampleCapture(() => user?.tenantId)
  const row = (p: ResidentialLeaveResponseDto, line: string, extra?: string) => {
    const s = students.get(p.studentId)
    const grade = s?.currentGradeLevel ? t('rooms.grade', { grade: [s.currentGradeLevel, s.classSection].filter(Boolean).join(' ') }) : ''
    return (
      // The drawn row has no chevron and no rule under it, which the kit's row would add.
      <a
        key={p.leaveId}
        href={HERE}
        onClick={(e) => {
          e.preventDefault()
          setOpen(p)
        }}
        className={cn('ef-rowitem flex min-h-14 w-full items-center gap-3 bg-background-secondary px-4 py-2 text-inherit no-underline', focusRing)}
      >
        <Avatar decorative name={p.studentName} size="md" />
        <span className="min-w-0 flex-1" data-clarity-mask="true">
          <span className="block text-phone-subhead font-medium leading-5.5 text-text-primary">
            {p.studentName}
            {grade && <span className="font-normal"> · {grade}</span>}
          </span>
          <span className="block text-phone-footnote leading-4.5 text-text-secondary">{line}</span>
          {extra && <span className="block text-phone-footnote leading-5.5 text-text-primary">{extra}</span>}
        </span>
        {p.status === 'out' && p.overdue && <StatusWord tone="danger" label={t('passes.late')} glyph={<Clock />} />}
      </a>
    )
  }
  const nothing = (words: string) => (
    <div className="ef-rowitem flex min-h-14 items-center px-4 py-2 text-phone-subhead font-medium leading-5.5 text-text-primary">{words}</div>
  )
  // No read says which parent asked, or how long ago; the sample school's two asks say it.
  const asked = (p: ResidentialLeaveResponseDto) => (sample && ASKED_BY[p.studentName ?? '']) || words.asked(p.createdAt)
  const where = (p: ResidentialLeaveResponseDto) => p.destination || p.reason

  const sub = t('passes.sub', { name: residence.name, asking: groups.asking.length, out: groups.out.length })
  // A residence with nobody asking or away has nothing to pick.
  const picks = others.filter((r) => r.residenceId === residence.residenceId || Object.values(groupPasses(read.data ?? [], r.residenceId)).some((g) => g.length))
  const frame = (body: React.ReactNode) => (
    <Frame title={t('passes.title')} sub={sub}>
      {picks.length > 1 && (
        <div className="mb-4 flex">
          <PillSelect label={t('rooms.residence')} value={residence.residenceId} onChange={onResidence} options={picks.map((r) => ({ value: r.residenceId, label: r.name }))} />
        </div>
      )}
      {body}
    </Frame>
  )
  if (read.state === 'loading') return frame(<LoadingState label={t('passes.loading')} size="page" />)
  if (read.state !== 'ready') return frame(<ErrorState title={t('passes.error')} onRetry={() => void read.refetch()} />)
  if (!groups.asking.length && !groups.leaving.length && !groups.out.length) {
    return frame(<EmptyState icon={<DoorOpen aria-hidden="true" />} title={t('passes.none')} description={t('passes.noneSub')} />)
  }

  const group = (label: string, n: number, rows: React.ReactNode, footer?: string) => (
    <section aria-label={label} className="mb-6">
      <h2 className="ef-display m-0 mx-1 mb-2 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]">
        {label} {n}
      </h2>
      <div className="ef-group overflow-hidden rounded-xl bg-background-secondary">{rows}</div>
      {footer && <p className="mx-4 mb-0 mt-1.5 text-xs leading-4 text-text-tertiary">{footer}</p>}
    </section>
  )
  const coming = (
    <>
      {group(
        agrees ? t('passes.askingYou') : decides ? t('passes.askingOffice') : t('passes.askingHead'),
        groups.asking.length,
        groups.asking.length ? groups.asking.map((p) => row(p, `${where(p)} · ${words.span(p.expectedOut, p.expectedReturn)}`, asked(p))) : nothing(t('passes.noAsk')),
      )}
      {groups.leaving.length > 0 &&
        group(
          t('passes.leaving'),
          groups.leaving.length,
          groups.leaving.map((p) =>
            row(p, `${where(p)} · ${t(p.collectedBy ? 'passes.leavesWith' : 'passes.leaves', { when: words.when(p.expectedOut), who: p.collectedBy })}`, t('passes.back', { when: words.when(p.expectedReturn) })),
          ),
        )}
    </>
  )
  const away = group(
    t('passes.out'),
    groups.out.length,
    groups.out.length ? groups.out.map((p) => row(p, `${where(p)} · ${t(p.overdue ? 'passes.due' : 'passes.back', { when: words.when(p.expectedReturn) })}`)) : nothing(t('passes.noOut')),
    decides && groups.out.length
      ? sample && groups.out.some((p) => p.overdue)
        ? 'Late back tells the residence head and the parent at 6 PM. Mark her in when she arrives.'
        : t('passes.markIn')
      : undefined,
  )
  return frame(
    <>
      <RecordColumns start={coming} end={away} />
      {open && (
        <PassSheet schoolId={schoolId} pass={open} decides={decides} agrees={agrees} room={roomOf(open.studentId)} student={students.get(open.studentId)} onClose={() => setOpen(undefined)} />
      )}
    </>,
  )
}
