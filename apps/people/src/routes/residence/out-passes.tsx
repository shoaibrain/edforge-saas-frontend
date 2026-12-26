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
import { ABACContext, useIsTenantAdmin, usePersonas } from '@edforge/abac'
import { useOwnAccount, usePasses, useResidences, useResidenceRooms } from '@edforge/api-client/hooks'
import { useSchoolSettings } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, LoadingState, NoAccess, PageHero, PillSelect, RecordColumns, RecordGroup, RecordRow, StatusWord } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess, serverTakesIt } from '../../lib/care-transport/access'
import { familyOf, groupPasses } from '../../lib/care-transport/passes'
import { PassSheet } from './PassSheet'
import { useRoll } from './useRoll'
import { useHeadTakes } from './useHeadTakes'
import { usePassWords } from './usePassWords'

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

  const page = (body: React.ReactNode) => (
    <div className="flex w-full flex-col gap-4">
      <PageHero variant="page" title={title} />
      {body}
    </div>
  )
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
  const [openId, setOpen] = useState<string>()
  // The row as last read, so an answer that arrives while the sheet is open shows in it.
  const open = read.data?.find((p) => p.leaveId === openId)

  const groups = useMemo(() => groupPasses(read.data ?? [], residence.residenceId), [read.data, residence.residenceId])
  const roomOf = (studentId: string) => rooms.data?.rooms.find((r) => r.beds.some((b) => b.studentId === studentId))?.name

  const row = (p: ResidentialLeaveResponseDto, line: string, extra?: string) => {
    const s = students.get(p.studentId)
    const grade = s?.currentGradeLevel ? t('rooms.grade', { grade: [s.currentGradeLevel, s.classSection].filter(Boolean).join(' ') }) : ''
    return (
      <RecordRow
        key={p.leaveId}
        lead={<Avatar decorative name={p.studentName} size="md" />}
        title={
          <span data-clarity-mask="true">
            {p.studentName}
            {grade && <span className="font-normal text-[rgb(var(--text-secondary))]"> · {grade}</span>}
          </span>
        }
        sub={<span data-clarity-mask="true">{line}</span>}
        after={extra ? <span className="block text-phone-footnote text-[rgb(var(--text-tertiary))]">{extra}</span> : undefined}
        value={p.status === 'out' && p.overdue ? <StatusWord tone="danger" label={t('passes.late')} glyph={<Clock />} /> : undefined}
        onPress={() => setOpen(p.leaveId)}
      />
    )
  }
  const where = (p: ResidentialLeaveResponseDto) => p.destination || p.reason

  const sub = t('passes.sub', { name: residence.name, asking: groups.asking.length, out: groups.out.length })
  const head = (
    <>
      <PageHero variant="page" title={t('passes.title')} description={sub} summary={sub} descriptionBelow />
      {others.length > 0 && (
        <div className="flex">
          <PillSelect label={t('rooms.residence')} value={residence.residenceId} onChange={onResidence} options={others.map((r) => ({ value: r.residenceId, label: r.name }))} />
        </div>
      )}
    </>
  )
  const frame = (body: React.ReactNode) => (
    <div className="flex w-full flex-col gap-4">
      {head}
      {body}
    </div>
  )
  if (read.state === 'loading') return frame(<LoadingState label={t('passes.loading')} size="page" />)
  if (read.state !== 'ready') return frame(<ErrorState title={t('passes.error')} onRetry={() => void read.refetch()} />)
  if (!groups.asking.length && !groups.leaving.length && !groups.out.length) {
    return frame(<EmptyState icon={<DoorOpen aria-hidden="true" />} title={t('passes.none')} description={t('passes.noneSub')} />)
  }

  const group = (label: string, n: number, rows: React.ReactNode, footer?: string) => (
    <section>
      <h2 className="ef-display m-0 mx-1 mb-2 text-lg leading-6.5 font-semibold text-[rgb(var(--text-primary))]">
        {label} <span className="font-normal text-[rgb(var(--text-tertiary))]">{n}</span>
      </h2>
      <RecordGroup aria-label={label} footer={footer}>
        {rows}
      </RecordGroup>
    </section>
  )
  const coming = (
    <>
      {group(
        agrees ? t('passes.askingYou') : decides ? t('passes.askingOffice') : t('passes.askingHead'),
        groups.asking.length,
        groups.asking.length ? groups.asking.map((p) => row(p, `${where(p)} · ${words.span(p.expectedOut, p.expectedReturn)}`, familyOf(p) === 'waiting' && p.status === 'requested' ? t('passes.waitingParent') : words.asked(p.createdAt))) : <RecordRow title={t('passes.noAsk')} />,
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
    groups.out.length ? groups.out.map((p) => row(p, `${where(p)} · ${t(p.overdue ? 'passes.due' : 'passes.back', { when: words.when(p.expectedReturn) })}`)) : <RecordRow title={t('passes.noOut')} />,
    decides && groups.out.length ? t('passes.markIn') : undefined,
  )
  return frame(
    <>
      <RecordColumns start={coming} end={away} />
      {open && (
        <PassSheet schoolId={schoolId} pass={open} decides={decides} agrees={agrees} room={roomOf(open.studentId)} student={students.get(open.studentId)} onClose={() => setOpen(undefined)} onStale={() => void read.refetch()} />
      )}
    </>,
  )
}
