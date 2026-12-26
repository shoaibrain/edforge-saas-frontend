/**
 * People › Residence › Health room (/people/residence/sick-bay).
 *
 * One question: who is here now, and what happens next. The nurse and an
 * organization admin write; leaders see who and since when, never why; no one
 * else gets anything. The server sends each reader only what they may see.
 *
 * Not drawn here, because no read gives them: the room's beds and the line
 * under the title, and the time the page was last refreshed.
 */
import { useEffect, useState } from 'react'
import { HeartPulse, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { usePersonas } from '@edforge/abac'
import { useGiveDose, useHealthDay, useMedicineDue, useUpdateVisit, type HealthVisitDetail, type HealthVisitSummary, type MedicineDueItem } from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolSettings } from '@edforge/date-utils'
import { useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, LoadingState, NoAccess, PageHero, RecordGroup, RecordRow, Sheet } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { healthRoomAccess } from '../../lib/care-transport/access'
import { dueLabel, firstName, hasDetail, isDoseDue, minutesSince, schoolClock } from '../../lib/care-transport/health-room'
import { clockLabel } from '../../lib/care-transport/pass-words'
import { VisitSheet } from './VisitSheet'

type Open = { visit?: HealthVisitSummary | HealthVisitDetail }

export default function HealthRoomRoute() {
  const { t } = useTranslation('people')
  useFramePage()
  const schoolId = useActiveSchoolId()
  const access = healthRoomAccess(usePersonas())
  const acts = access === 'act'
  const day = useHealthDay(schoolId, { canRead: access !== 'none' })
  const medicine = useMedicineDue(schoolId, { canRead: acts })
  const [sheet, setSheet] = useState<Open | null>(null)
  const log = acts && day.state === 'ready' ? () => setSheet({}) : undefined
  // The drawing's one filled button is the visit still to write, so a new visit is a plain one.
  const another = log ? (
    <button type="button" className="ef-btn plain" onClick={log}>
      <Plus aria-hidden="true" className="size-4" />
      {t('health.log')}
    </button>
  ) : undefined

  const title = t('health.title')
  const page = (body: React.ReactNode) => (
    <div className="flex w-full flex-col gap-4">
      <PageHero variant="page" title={title} secondary={another} />
      {body}
    </div>
  )

  if (day.state === 'loading') return page(<LoadingState label={t('health.loading')} size="page" />)
  if (day.state === 'off') return page(<EmptyState icon={<HeartPulse aria-hidden />} title={t('health.off')} />)
  if (day.state === 'refused') return page(<NoAccess page={title} title={t('health.noAccess')} who={t('health.who')} />)
  if (!day.data || !schoolId) return page(<ErrorState title={t('health.error')} onRetry={() => void day.refetch()} />)

  const { open, earlier, totalToday } = day.data
  return page(
    <>
      <Lead open={open} total={totalToday} mine={acts} />
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Here schoolId={schoolId} open={open} acts={acts} onOpen={(visit) => setSheet({ visit })} />
          {another && <div className="flex justify-center lg:hidden">{another}</div>}
          <Earlier visits={earlier} onOpen={acts ? (visit) => setSheet({ visit }) : undefined} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {acts && <Medicine schoolId={schoolId} items={medicine.data?.items} failed={medicine.state === 'failed'} onRetry={() => void medicine.refetch()} />}
          <Told />
        </div>
      </div>
      {sheet && <VisitSheet schoolId={schoolId} visit={sheet.visit} open={open} onClose={() => setSheet(null)} />}
    </>,
  )
}

function Lead({ open, total, mine }: { open: readonly HealthVisitSummary[]; total: number; mine: boolean }) {
  const { t, i18n } = useTranslation('people')
  const names = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(open.map((v) => firstName(v.studentName)))
  const unwritten = open.find((v) => v.status === 'not_written')
  const lead = !open.length
    ? [t(mine ? 'health.noneMine' : 'health.none'), t('health.visitsToday', { count: total })].join(' ')
    : [t(mine ? 'health.withYou' : 'health.inRoom', { names, count: open.length }), mine && unwritten ? t('health.unwritten', { name: firstName(unwritten.studentName) }) : null].filter(Boolean).join(' ')
  return <h2 className="ef-display m-0 max-w-lg text-2xl font-semibold leading-8 text-[rgb(var(--text-primary))]">{lead}</h2>
}

const gradeOf = (t: (key: string, o: Record<string, unknown>) => string, v: HealthVisitSummary) => (v.gradeLevel ? t('rooms.grade', { grade: v.gradeLevel }) : '')

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/** Each student in the room, with how long they have been here. */
function Here({ schoolId, open, acts, onOpen }: { schoolId: string; open: readonly HealthVisitSummary[]; acts: boolean; onOpen: (v: HealthVisitSummary) => void }) {
  const { t, i18n } = useTranslation('people')
  const timeZone = useSchoolSettings()?.timezone
  const update = useUpdateVisit(schoolId)
  const now = useNow()
  if (!open.length) return null
  const firstUnwritten = open.find((v) => v.status === 'not_written')?.visitId

  const leave = async (v: HealthVisitSummary) => {
    if (update.isPending) return
    try {
      await update.mutateAsync({ visitId: v.visitId, leftAt: new Date().toISOString() })
      toast.success(t('health.left', { name: firstName(v.studentName) }))
    } catch (error) {
      toast.error(readApiError(error).message || t('health.saveFailed', { name: firstName(v.studentName) }))
    }
  }

  return (
    <ul aria-label={t('health.here')} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {open.map((v) => {
        const name = firstName(v.studentName)
        const why = hasDetail(v) && v.why ? (v.whyNote ?? t(`health.why.${v.why}`)) : ''
        return (
          <li key={v.visitId} data-clarity-mask="true" className="flex w-[calc(50%-var(--spacing)*1)] flex-col items-center gap-1 rounded-2xl md:w-60 border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-3 text-center">
            <Avatar decorative name={v.studentName} size="lg" />
            <b className="text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{name}</b>
            <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{[gradeOf(t, v), why].filter(Boolean).join(' · ')}</span>
            <span className="text-phone-footnote tabular-nums text-[rgb(var(--text-primary))]">{t('health.since', { time: clockLabel(v.arrivedAt, i18n.language, timeZone), minutes: minutesSince(v.arrivedAt, now) })}</span>
            <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{t(`health.status.${v.status}`)}</span>
            {acts && (
              <span className="mt-auto flex flex-wrap items-center justify-center gap-1 pt-2">
                {v.status === 'not_written' ? (
                  <button type="button" className={v.visitId === firstUnwritten ? 'ef-btn filled' : 'ef-btn gray'} onClick={() => onOpen(v)}>
                    <Pencil aria-hidden="true" className="size-4" />
                    {t('health.logNamed', { name })}
                  </button>
                ) : (
                  <>
                    <button type="button" className="ef-btn plain" aria-label={t('health.changeNamed', { name })} onClick={() => onOpen(v)}>{t('health.change')}</button>
                    <button type="button" className="ef-btn plain" aria-label={t('health.goneNamed', { name })} onClick={() => void leave(v)}>{t('health.gone')}</button>
                  </>
                )}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function Earlier({ visits, onOpen }: { visits: readonly HealthVisitSummary[]; onOpen?: (v: HealthVisitSummary) => void }) {
  const { t, i18n } = useTranslation('people')
  const timeZone = useSchoolSettings()?.timezone
  if (!visits.length) return null
  const time = (iso: string) => clockLabel(iso, i18n.language, timeZone)
  return (
    <RecordGroup heading={t('health.earlier')} className="mb-0">
      {visits.map((v) => {
        const why = hasDetail(v) && v.why ? (v.whyNote ?? t(`health.why.${v.why}`)) : ''
        const done = hasDetail(v) ? v.done.map((a) => t(`health.action.${a}`)).join(', ') : ''
        const end = v.leftAt ? t(v.status === 'gone_home' ? 'health.wentHome' : 'health.backAt', { time: time(v.leftAt) }) : ''
        return (
          <RecordRow
            key={v.visitId}
            lead={
              <span className="flex flex-none items-center gap-2">
                <span className="w-16 text-phone-footnote tabular-nums text-[rgb(var(--text-secondary))]">{time(v.arrivedAt)}</span>
                <Avatar decorative name={v.studentName} size="sm" />
              </span>
            }
            title={<span data-clarity-mask="true">{[v.studentName, gradeOf(t, v)].filter(Boolean).join(', ')}</span>}
            sub={<span data-clarity-mask="true">{[why, done, end].filter(Boolean).join(' · ')}</span>}
            onPress={onOpen ? () => onOpen(v) : undefined}
          />
        )
      })}
    </RecordGroup>
  )
}

/** Medicine to give today: what, when, who asked, and whether it was given. */
function Medicine({ schoolId, items, failed, onRetry }: { schoolId: string; items?: readonly MedicineDueItem[]; failed: boolean; onRetry: () => void }) {
  const { t, i18n } = useTranslation('people')
  const timeZone = useSchoolSettings()?.timezone
  const give = useGiveDose(schoolId)
  const clock = schoolClock(useNow(), timeZone)
  const [asking, setAsking] = useState<MedicineDueItem | null>(null)
  if (failed) return <ErrorState title={t('health.medicineError')} onRetry={onRetry} />
  if (!items?.length) return null

  const confirm = async () => {
    if (!asking || give.isPending) return
    try {
      await give.mutateAsync({ orderId: asking.orderId, studentId: asking.studentId, ...(asking.dueTime && { dueTime: asking.dueTime }) })
      toast.success(t('health.given'))
      setAsking(null)
    } catch (error) {
      toast.error(readApiError(error).message || t('health.giveFailed'))
    }
  }

  return (
    <RecordGroup heading={t('health.medicine')} className="mb-0">
      {items.map((m) => {
        const given = m.given[0]
        const when = m.dueTime ? t(isDoseDue(m, clock) ? 'health.dueNow' : 'health.dueAt', { time: dueLabel(m.dueTime, i18n.language) }) : t('health.asNeeded')
        return (
          <RecordRow
            key={`${m.orderId}:${m.dueTime ?? 'needed'}`}
            lead={<Avatar decorative name={m.studentName} size="sm" />}
            title={<span data-clarity-mask="true">{m.studentName} · {m.medicine}, {m.dose}</span>}
            sub={<span data-clarity-mask="true">{[when, t(`health.writtenBy.${m.writtenBy}`), m.instructions].filter(Boolean).join(' · ')}</span>}
            value={given ? t('health.givenAt', { time: clockLabel(given.at, i18n.language, timeZone) }) : undefined}
            job={given && m.dueTime ? undefined : { label: t('health.give'), onPress: () => setAsking(m) }}
          />
        )
      })}
      {asking && (
        <Sheet
          open
          onClose={() => setAsking(null)}
          title={t('health.giveTitle', { name: firstName(asking.studentName) })}
          footer={<button type="button" className="ef-btn filled w-full" aria-disabled={give.isPending || undefined} onClick={() => void confirm()}>{t('health.markGiven')}</button>}
        >
          <p className="m-0" data-clarity-mask="true">{t('health.giveLine', { medicine: asking.medicine, dose: asking.dose, name: asking.studentName })}</p>
        </Sheet>
      )}
    </RecordGroup>
  )
}

function Told() {
  const { t } = useTranslation('people')
  return (
    <RecordGroup heading={t('health.told')} className="mb-0">
      {(['family', 'teacher', 'leaders'] as const).map((who) => (
        <RecordRow key={who} title={t(`health.toldWho.${who}`)} sub={t(`health.toldWhat.${who}`)} />
      ))}
    </RecordGroup>
  )
}
