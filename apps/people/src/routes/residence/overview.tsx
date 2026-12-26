/**
 * People › Residence (/people/residence).
 *
 * One question: is everyone in tonight? The answer is a sentence, then a row
 * for each residence with its night attendance, then who is out. The residence
 * head and the organization admin change things, leaders read, everyone else
 * gets nothing.
 */
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { BedDouble } from 'lucide-react'
import { ABACContext, isSampleCapture, useIsTenantAdmin, usePersonas } from '@edforge/abac'
import { useNightAttendance, useOwnAccount, usePasses, useResidenceRooms, useResidences, useResidencies } from '@edforge/api-client/hooks'
import { useAllStaff } from '../../hooks/useAllStaff'
import { useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, LoadingState, NoAccess, OverviewSection, PageHero, RecordGroup, RecordRow, useIsPhone, useMediaQuery, MobilePageFrame, Button, cn, focusRing } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess, serverTakesIt } from '../../lib/care-transport/access'
import { tonightOf, type Tonight } from '../../lib/care-transport/overview'
import { groupPasses } from '../../lib/care-transport/passes'
import { clockLabel } from '../../lib/care-transport/pass-words'
import { countPlan, roomPlan } from '../../lib/care-transport/rooms'
import { usePassWords } from './usePassWords'
import { useRoll } from './useRoll'
import { useHeadTakes } from './useHeadTakes'
import { EveningLine, ProgramRows, ShiftRows, When } from './overview-evening'

interface Residence {
  residenceId: string
  name: string
  wardenStaffIds?: readonly string[]
}

/** What one row learned, for the sentence over them all. */
interface Report {
  name: string
  tonight?: Tonight
  boarders: number
}

export default function ResidenceOverview() {
  const { t } = useTranslation('people')
  useFramePage()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId()
  const user = useContext(ABACContext)?.user
  const account = useOwnAccount(user?.id)
  const staffId = account.data?.staffId
  const admin = useIsTenantAdmin()
  const headTakes = useHeadTakes()
  const phone = useIsPhone()
  // Drawn: no head button on a phone or iPad. The iPad's dock carries the job; a phone's keeps the module's places.
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const barAction = !phone && !touch
  const sample = isSampleCapture(() => user?.tenantId)
  const residences = useResidences(schoolId)
  const open = useMemo(() => (residences.data ?? []).filter((r) => r.isActive), [residences.data])
  const own = open.find((r) => !!staffId && r.wardenStaffIds?.includes(staffId))
  const personas = usePersonas({ warden: !!own })
  const access = rtAccess('care/overview', personas)
  const acts = access === 'act' && (admin || !!own)
  const give = acts && serverTakesIt(admin, personas, headTakes) && (own ?? open[0]) ? () => void navigate({ href: `/people/residence/rooms?give=1&residence=${encodeURIComponent((own ?? open[0]).residenceId)}` }) : undefined
  useDockPlace(access === 'none' || !open.length ? null : { shape: 'list', kind: 'Residence', jobs: give && !phone ? { 'Give a bed': { onPress: give, icon: BedDouble } } : {} })
  const [reports, setReports] = useState<Record<string, Report>>({})
  const report = useCallback((id: string, r: Report) => setReports((all) => (JSON.stringify(all[id]) === JSON.stringify(r) ? all : { ...all, [id]: r })), [])

  // With one kind of care the place says its own word; the sample school has three.
  const title = sample ? 'Care' : t('care.title')
  const all = open.map((r) => reports[r.residenceId])
  const boarders = all.every(Boolean) ? all.reduce((n, r) => n + r.boarders, 0) : undefined
  const residenceCount = t('care.residences', { count: open.length })
  const sub = [sample ? `${residenceCount}, after-school care and homework club` : residenceCount, boarders !== undefined ? t('care.boarders', { count: boarders }) : null].filter(Boolean).join(' · ')
  const page = (body: React.ReactNode, description?: string, secondary?: React.ReactNode) =>
    // A phone's place root: the shell's bar names it and the school under it.
    phone ? (
      <MobilePageFrame chrome="root" title={title} titleDisplay="content" className="bg-transparent">
        {/* The frame already pads the page; the root frame's own 16 px would double it. */}
        <div className="-mx-4 flex flex-col">
          {description && <p className="m-0 text-phone-subhead leading-5.5 text-text-secondary">{description}</p>}
          {body}
        </div>
      </MobilePageFrame>
    ) : (
      <div className="flex w-full flex-col gap-4">
        <PageHero variant="page" title={title} description={description} descriptionBelow secondary={secondary} />
        {body}
      </div>
    )

  if (residences.state === 'loading' || account.state === 'loading') return page(<LoadingState label={t('care.loading')} size="page" />)
  if (residences.state === 'off') return page(<EmptyState title={t('rooms.off')} />)
  // These rows say where children are: anyone not named for this view gets nothing.
  if (residences.state === 'refused' || (residences.state === 'ready' && access === 'none')) return page(<NoAccess page={title} title={t('care.noAccess')} who={t('rooms.who')} />)
  if (residences.state !== 'ready') return page(<ErrorState title={t('care.error')} onRetry={() => void residences.refetch()} />)
  if (!schoolId || !open.length) return page(<EmptyState icon={<BedDouble aria-hidden />} title={t('care.none')} description={t('care.noneSub')} />)

  return page(
    // The drawing's own gaps: the kit's groups and sections carry their margins.
    <div className="flex flex-col">
      <Lead reports={all} sample={sample} />
      {sample && (
        <>
          <p className="mb-0 mt-2.5 text-phone-footnote leading-4.5 text-text-secondary">As of 8:10 PM</p>
          <div className="mb-6">
            <EveningLine residences={open.map((r) => ({ key: r.residenceId, name: r.name, hour: reports[r.residenceId]?.tonight?.done ? 20.08 : 20, done: !!reports[r.residenceId]?.tonight?.done }))} />
          </div>
        </>
      )}
      <RecordGroup variant="list" aria-label={t('care.tonight')}>
        {open.map((r) => (
          <ResidenceRow
            key={r.residenceId}
            schoolId={schoolId}
            residence={r}
            // Attendance is opened by whoever takes it; others read the plan.
            takes={acts && (admin || r.wardenStaffIds?.includes(staffId ?? '') === true)}
            onReport={report}
            sample={sample}
          />
        ))}
        {sample && <ProgramRows />}
      </RecordGroup>
      <Duty schoolId={schoolId} residences={open} sample={sample} warden={!!own} />
      <Out schoolId={schoolId} residences={open} sample={sample} />
      {access === 'read' && <p className="text-phone-footnote text-[rgb(var(--text-secondary))]">{t('care.readOnly')}</p>}
    </div>,
    sub,
    give && barAction ? <Button variant="filled" onClick={give}><BedDouble aria-hidden="true" className="h-5! w-5!" />{t('rooms.give')}</Button> : undefined,
  )
}

/** The answer, once every residence has said how its night attendance stands. */
function Lead({ reports, sample }: { reports: (Report | undefined)[]; sample: boolean }) {
  const { t, i18n } = useTranslation('people')
  if (reports.some((r) => !r?.tonight)) return null
  const known = reports as (Report & { tonight: Tonight })[]
  const missing = known.reduce((n, r) => n + r.tonight.missing, 0)
  const left = known.filter((r) => !r.tonight.done && r.boarders > 0).map((r) => r.name)
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(left)
  // The drawn sentence also speaks for after-school care, which no read answers.
  const lead = sample
    ? 'Every girl is accounted for, and every after-school child went home. The boys’ attendance hasn’t started.'
    : missing ? t('care.missing', { count: missing }) : left.length ? t('care.toTake', { names: list }) : t('care.allIn')
  return (
    <h2
      className={
        /* allow-arbitrary-spacing: the drawn lead is 26/32 (22/28 on a phone), a size the scale has no step for */
        'ef-display mb-0 mt-1 max-w-[30ch] text-[26px] font-[650] leading-8 tracking-[-0.01em] text-[rgb(var(--text-primary))] phone:mt-4 phone:text-[22px] phone:leading-7'
      }
    >
      {lead}
    </h2>
  )
}

interface RowProps {
  schoolId: string
  residence: Residence
  takes: boolean
  onReport: (residenceId: string, report: Report) => void
  sample: boolean
}

function ResidenceRow({ schoolId, residence, takes, onReport, sample }: RowProps) {
  const phone = useIsPhone()
  const { residenceId, name } = residence
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const today = useSchoolToday()
  const timeZone = useSchoolSettings()?.timezone
  const sheet = useNightAttendance(schoolId, residenceId, { date: today, session: 'night' })
  const occupancy = useResidenceRooms(schoolId, residenceId)
  const stays = useResidencies(schoolId, { residenceId })
  const staff = useAllStaff(schoolId)

  const beds = useMemo(() => (occupancy.data ? countPlan(roomPlan(occupancy.data, stays.data ?? [])) : undefined), [occupancy.data, stays.data])
  const boarders = useMemo(() => occupancy.data?.rooms.reduce((n, r) => n + r.beds.filter((b) => b.studentId).length, 0), [occupancy.data])
  const tonight = useMemo(() => (sheet.data ? tonightOf(sheet.data) : undefined), [sheet.data])
  useEffect(() => {
    if (boarders !== undefined) onReport(residenceId, { name, tonight, boarders })
  }, [residenceId, name, tonight, boarders, onReport])

  const head = staff.rows.find((s) => residence.wardenStaffIds?.includes(s.staffId))
  const found = !tonight
    ? null
    : tonight.done
      ? [t('care.in', { count: tonight.in }), tonight.away ? t('care.away', { count: tonight.away }) : null, tonight.missing ? t('care.notFound', { count: tonight.missing }) : null].filter(Boolean).join(', ')
      : sample ? 'not started yet' : t('care.notTaken')
  const to = takes && !tonight?.done ? `/people/residence/night-attendance?residence=${encodeURIComponent(residenceId)}` : `/people/residence/rooms?residence=${encodeURIComponent(residenceId)}`
  return (
    <RecordRow
      lead={
        <When
          // No read says when attendance opened; the sample school's opened at 8:00.
          time={tonight?.done && tonight.takenAt ? clockLabel(tonight.takenAt, i18n.language, timeZone).replace(/\s?[AP]M$/, '') : sample && tonight ? '8:00' : undefined}
          word={tonight ? (tonight.done ? t('care.done') : sample ? 'opened' : t('care.open')) : undefined}
          open={!!tonight && !tonight.done}
        />
      }
      title={name}
      sub={[head ? `${head.firstName} ${head.lastSurname}` : null, found].filter(Boolean).join(' · ')}
      value={!phone && beds ? <span className="text-sm leading-4.5">{t('care.free', { count: beds.free })}</span> : undefined}
      href={to}
      onPress={() => void navigate({ href: to })}
    />
  )
}

/** The heads of the residences, who have them tonight. */
function Duty({ schoolId, residences, sample, warden }: { schoolId: string; residences: readonly Residence[]; sample: boolean; warden: boolean }) {
  const { t, i18n } = useTranslation('people')
  const staff = useAllStaff(schoolId)
  const heads = staff.rows.filter((s) => residences.some((r) => r.wardenStaffIds?.includes(s.staffId)))
  if (!heads.length) return null
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' })
  // No read says who is on duty: only the sample school may say so.
  const heading = sample ? t('care.onDuty') : t('care.heads')
  const theirs = residences.filter((r) => heads.some((h) => r.wardenStaffIds?.includes(h.staffId))).map((r) => r.name)
  return (
    <OverviewSection title={heading} link={sample ? { label: <span className="leading-5.5">Duty for the week</span>, href: '/people/residence', onSelect: () => undefined, plain: true } : undefined} className={SECTION}>
      <RecordGroup variant="list" aria-label={heading}>
        <RecordRow
          lead={<span className="flex shrink-0 gap-0.75 pl-0.75 [&>*]:h-7 [&>*]:w-7">{heads.map((h) => <Avatar key={h.staffId} decorative name={`${h.firstName} ${h.lastSurname}`} size="md" />)}</span>}
          // The drawn row carries its own fill and only tells.
          className="!rounded-none bg-background-secondary"
          title={list.format(heads.map((h) => `${h.firstName} ${h.lastSurname}`))}
          sub={sample ? 'Girls’ and boys’ residences until 6 AM' : list.format(theirs)}
        />
        {sample && <ShiftRows warden={warden} />}
      </RecordGroup>
    </OverviewSection>
  )
}

const PASSES = '/people/residence?view=passes'
/** The drawn section head sits 4 px inside its group. */
const SECTION = 'mb-0 w-full [&>div:first-child]:px-1 [&_h2]:flex-1 [&_.ef-group]:overflow-hidden'

/** Who is away tonight, and how many are waiting for an answer. */
function Out({ schoolId, residences, sample }: { schoolId: string; residences: readonly Residence[]; sample: boolean }) {
  const { t } = useTranslation('people')
  const navigate = useNavigate()
  const read = usePasses(schoolId, {})
  const students = useRoll(schoolId)
  const words = usePassWords(useSchoolSettings()?.timezone)
  const groups = residences.map((r) => groupPasses(read.data ?? [], r.residenceId))
  const out = groups.flatMap((g) => g.out)
  const asking = groups.reduce((n, g) => n + g.asking.length, 0)
  if (read.state !== 'ready') return null
  const passes = () => void navigate({ href: PASSES })
  return (
    <OverviewSection title={t('care.outTonight')} link={{ label: <span className="leading-5.5">{asking ? `${t('care.passes')} · ${t('care.asking', { count: asking })}` : t('care.passes')}</span>, href: PASSES, onSelect: passes, plain: true }} className={SECTION}>
    <RecordGroup variant="list" aria-label={t('care.outTonight')} // A pass can be written by the office, so only the sample school says parents asked.
      footer={sample ? `Parents asked for these and the residence head said yes. ${t('care.fees')}` : t('care.fees')}>
      {out.map((p) => {
        const s = students.get(p.studentId)
        return (
          // The drawn pass row has no chevron, which the kit's row would add.
          <a
            key={p.leaveId}
            href={PASSES}
            onClick={(e) => { e.preventDefault(); passes() }}
            className={cn('ef-rowitem flex min-h-14 w-full items-center gap-3 px-4 py-2 text-inherit no-underline', focusRing)}
          >
            <Avatar decorative name={p.studentName ?? ''} size="md" />
            <span className="min-w-0 flex-1" data-clarity-mask="true">
              <span className="block text-phone-subhead font-medium leading-5.5 text-text-primary">
                {p.studentName}
                {s?.currentGradeLevel && <span className="font-normal">{` · ${t('rooms.grade', { grade: [s.currentGradeLevel, s.classSection].filter(Boolean).join(' ') })}`}</span>}
              </span>
              <span className="block text-phone-footnote leading-4.5 text-text-secondary">{[p.destination, t(p.overdue ? 'passes.due' : 'passes.back', { when: words.when(p.expectedReturn) })].filter(Boolean).join(' · ')}</span>
            </span>
          </a>
        )
      })}
    </RecordGroup>
    </OverviewSection>
  )
}
