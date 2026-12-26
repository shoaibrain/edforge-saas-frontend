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
import { BedDouble, ChevronRight, Plus } from 'lucide-react'
import { ABACContext, useIsTenantAdmin, usePersonas } from '@edforge/abac'
import { useNightAttendance, useOwnAccount, usePasses, useResidenceRooms, useResidences, useResidencies, useStaffList } from '@edforge/api-client/hooks'
import { useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, LoadingState, NoAccess, PageHero, RecordGroup, RecordRow, type PageHeroPrimary } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess, serverTakesIt } from '../../lib/care-transport/access'
import { tonightOf, type Tonight } from '../../lib/care-transport/overview'
import { groupPasses } from '../../lib/care-transport/passes'
import { clockLabel } from '../../lib/care-transport/pass-words'
import { countPlan, roomPlan } from '../../lib/care-transport/rooms'
import { usePassWords } from './usePassWords'
import { useRoll } from './useRoll'
import { useHeadTakes } from './useHeadTakes'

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
  const residences = useResidences(schoolId)
  const open = useMemo(() => (residences.data ?? []).filter((r) => r.isActive), [residences.data])
  const own = open.find((r) => !!staffId && r.wardenStaffIds?.includes(staffId))
  const personas = usePersonas({ warden: !!own })
  const access = rtAccess('care/overview', personas)
  const acts = access === 'act' && (admin || !!own)
  const give = acts && serverTakesIt(admin, personas, headTakes) && (own ?? open[0]) ? () => void navigate({ href: `/people/residence/rooms?give=1&residence=${encodeURIComponent((own ?? open[0]).residenceId)}` }) : undefined
  useDockPlace(access === 'none' || !open.length ? null : { shape: 'list', kind: 'Residence', jobs: give ? { 'Give a bed': { onPress: give, icon: BedDouble } } : {} })
  const [reports, setReports] = useState<Record<string, Report>>({})
  const report = useCallback((id: string, r: Report) => setReports((all) => (JSON.stringify(all[id]) === JSON.stringify(r) ? all : { ...all, [id]: r })), [])

  const title = t('care.title')
  const all = open.map((r) => reports[r.residenceId])
  const boarders = all.every(Boolean) ? all.reduce((n, r) => n + r.boarders, 0) : undefined
  const sub = [t('care.residences', { count: open.length }), boarders !== undefined ? t('care.boarders', { count: boarders }) : null].filter(Boolean).join(' · ')
  const page = (body: React.ReactNode, description?: string, primary?: PageHeroPrimary) => (
    <div className="flex w-full flex-col gap-4">
      <PageHero variant="page" title={title} description={description} descriptionBelow primary={primary} />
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
    <>
      <Lead reports={all} />
      <RecordGroup aria-label={t('care.tonight')}>
        {open.map((r) => (
          <ResidenceRow
            key={r.residenceId}
            schoolId={schoolId}
            residence={r}
            // Attendance is opened by whoever takes it; others read the plan.
            takes={acts && (admin || r.wardenStaffIds?.includes(staffId ?? '') === true)}
            onReport={report}
          />
        ))}
      </RecordGroup>
      <Out schoolId={schoolId} residences={open} />
      {access === 'read' && <p className="text-phone-footnote text-[rgb(var(--text-secondary))]">{t('care.readOnly')}</p>}
    </>,
    sub,
    give ? { label: t('rooms.give'), icon: <Plus aria-hidden />, onClick: give } : undefined,
  )
}

/** The answer, once every residence has said how its night attendance stands. */
function Lead({ reports }: { reports: (Report | undefined)[] }) {
  const { t, i18n } = useTranslation('people')
  if (reports.some((r) => !r?.tonight)) return null
  const known = reports as (Report & { tonight: Tonight })[]
  const missing = known.reduce((n, r) => n + r.tonight.missing, 0)
  const left = known.filter((r) => !r.tonight.done && r.boarders > 0).map((r) => r.name)
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(left)
  const lead = missing ? t('care.missing', { count: missing }) : left.length ? t('care.toTake', { names: list }) : t('care.allIn')
  return <h2 className="ef-display m-0 max-w-lg text-2xl font-semibold leading-8 text-[rgb(var(--text-primary))]">{lead}</h2>
}

interface RowProps {
  schoolId: string
  residence: Residence
  takes: boolean
  onReport: (residenceId: string, report: Report) => void
}

function ResidenceRow({ schoolId, residence, takes, onReport }: RowProps) {
  const { residenceId, name } = residence
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const today = useSchoolToday()
  const timeZone = useSchoolSettings()?.timezone
  const sheet = useNightAttendance(schoolId, residenceId, { date: today, session: 'night' })
  const occupancy = useResidenceRooms(schoolId, residenceId)
  const stays = useResidencies(schoolId, { residenceId })
  const staff = useStaffList(schoolId, { limit: 200 })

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
      : t('care.notTaken')
  return (
    <RecordRow
      lead={
        <span className="w-12 shrink-0 tabular-nums">
          {tonight?.done && tonight.takenAt ? <b className="block text-phone-footnote font-semibold">{clockLabel(tonight.takenAt, i18n.language, timeZone)}</b> : null}
          {tonight && <small className="block text-phone-caption-1 text-[rgb(var(--text-secondary))]">{tonight.done ? t('care.done') : t('care.open')}</small>}
        </span>
      }
      title={name}
      sub={[head ? `${head.firstName} ${head.lastSurname}` : null, found].filter(Boolean).join(' · ')}
      value={
        <span className="inline-flex items-center gap-2">
          {beds ? t('care.free', { count: beds.free }) : null}
          <ChevronRight className="size-4" aria-hidden />
        </span>
      }
      onPress={() => void navigate({ href: takes && !tonight?.done ? `/people/residence/night-attendance?residence=${encodeURIComponent(residenceId)}` : `/people/residence/rooms?residence=${encodeURIComponent(residenceId)}` })}
    />
  )
}

/** Who is away tonight, and how many are waiting for an answer. */
function Out({ schoolId, residences }: { schoolId: string; residences: readonly Residence[] }) {
  const { t } = useTranslation('people')
  const navigate = useNavigate()
  const read = usePasses(schoolId, {})
  const students = useRoll(schoolId)
  const words = usePassWords(useSchoolSettings()?.timezone)
  const groups = residences.map((r) => groupPasses(read.data ?? [], r.residenceId))
  const out = groups.flatMap((g) => g.out)
  const asking = groups.reduce((n, g) => n + g.asking.length, 0)
  if (read.state !== 'ready') return null
  const passes = () => void navigate({ href: '/people/residence?view=passes' })
  return (
    <RecordGroup heading={t('care.outTonight')} footer={t('care.fees')}>
      {out.map((p) => {
        const s = students.get(p.studentId)
        return (
          <RecordRow
            key={p.leaveId}
            lead={<Avatar decorative name={p.studentName ?? ''} size="md" />}
            title={<span data-clarity-mask="true">{p.studentName}{s?.currentGradeLevel ? ` · ${t('rooms.grade', { grade: [s.currentGradeLevel, s.classSection].filter(Boolean).join(' ') })}` : ''}</span>}
            sub={<span data-clarity-mask="true">{[p.destination, t(p.overdue ? 'passes.due' : 'passes.back', { when: words.when(p.expectedReturn) })].filter(Boolean).join(' · ')}</span>}
            onPress={passes}
          />
        )
      })}
      <RecordRow title={t('care.passes')} value={asking ? t('care.asking', { count: asking }) : undefined} onPress={passes} />
    </RecordGroup>
  )
}
