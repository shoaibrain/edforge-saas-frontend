/**
 * The one Decide panel (P6, approved screen "Decide a leave request"): a
 * request opens beside the board, a sheet on a phone, with what it takes to
 * answer in one look: who, the type and school days, the dates in the
 * school's calendar (Gregorian beside them on a Bikram Sambat school), the
 * reason in their words, their leave this year by type (days taken, never an
 * allowance: the school keeps no leave policy, A9), the classes it touches
 * and who else is away those days. Whoever decides (manage:staff) answers:
 * Approve names the days; Turn down asks for one reason the person sees; an
 * approved leave can be cancelled with a reason. A vice principal reads the
 * same request and is told who decides. A save that fails keeps the panel
 * open and says nothing changed; offline, nothing can be sent, so it says so.
 */
import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { Button, Drawer, InlineAlert, useOnlineStatus } from '@edforge/ui'
import { Field, Textarea } from '@edforge/ui/forms'
import { classOf, covers, daysBetween, jobKey, leaveThisYear, leaveTypeKey, weekdayOf, type LeaveRow, type PersonRow } from '../../lib/people'
import { useStaffLeaveRequests } from '../../hooks/useStaff'
import { useClassPeriods } from '../../hooks/useClassPeriods'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { daysAgo } from '../staff-list/quick-action'
import { useLeaveRange, useLeaveTypeWord } from './leave-words'

const H3 = 'm-0 mb-2 text-sm font-semibold text-[rgb(var(--text-secondary))]'
const GROUP = 'flex flex-col divide-y divide-[rgb(var(--separator))] rounded-2xl bg-[rgb(var(--background-secondary))]'
const ITEM = 'flex items-center gap-3 px-4 py-3'
/** A long leave touches many weeks: the classes on its first school days say enough. */
const CLASS_DAYS = 5

type Mode = 'view' | 'turnDown' | 'cancel'

export interface DecidePanelProps {
  row: LeaveRow
  person?: PersonRow
  /** manage:staff: approve, turn down and cancel. */
  canDecide: boolean
  /** The school's principal, named where a vice principal is told who decides. */
  principal?: string
  busy: boolean
  today: string
  schoolDays: readonly number[]
  schoolId: string | null
  yearStart?: string
  personOf: (staffId: string) => PersonRow | undefined
  onClose: () => void
  onApprove: () => Promise<boolean>
  onTurnDown: (reason: string) => Promise<boolean>
  onCancel: (reason: string) => Promise<boolean>
}

export function DecidePanel({ row, person, canDecide, principal, busy, today, schoolDays, schoolId, yearStart, personOf, onClose, onApprove, onTurnDown, onCancel }: DecidePanelProps) {
  const { t, i18n } = useTranslation('people')
  const { format, calendar } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const online = useOnlineStatus()
  const range = useLeaveRange()
  const typeWord = useLeaveTypeWord()
  const [mode, setMode] = useState<Mode>('view')
  const [text, setText] = useState('')
  const [failed, setFailed] = useState<Mode | 'approve' | null>(null)
  const l = row.leave
  const n = (v: number) => localDigits(v, i18n.language)
  const first = person?.staff.firstName ?? l.staffName.split(' ')[0]
  const mine = useStaffLeaveRequests(l.staffId).data
  const year = useMemo(() => leaveThisYear(mine ?? [], { from: yearStart ?? `${today.slice(0, 4)}-01-01`, to: today, today, schoolDays }), [mine, yearStart, today, schoolDays])
  const periods = useClassPeriods(person?.teaching.classrooms.some((c) => c.meetings?.length) ? schoolId : null)
  const classes = useMemo(() => {
    const rooms = person?.teaching.classrooms ?? []
    const names = new Map(periods.map((p) => [p.periodId, p.classPeriodName]))
    const open = daysBetween(l.startDate.slice(0, 10), l.endDate.slice(0, 10)).filter((d) => schoolDays.includes(weekdayOf(d))).slice(0, CLASS_DAYS)
    return rooms.map((c) => ({
      id: c.sectionId,
      title: [classOf(c), c.courseName].filter((v, i, all) => v && all.indexOf(v) === i).join(' · '),
      days: open.flatMap((d) => {
        const on = (c.meetings ?? []).filter((m) => m.dayOfWeek === weekdayOf(d)).map((m) => names.get(m.classPeriodId)).filter((v): v is string => !!v)
        return on.length ? [`${format(d, 'weekday')} · ${on.join(', ')}`] : []
      }),
      timetabled: !!c.meetings?.length,
    }))
  }, [person, periods, l.startDate, l.endDate, schoolDays, format])
  const touched = classes.filter((c) => !c.timetabled || c.days.length > 0)

  const waiting = row.state === 'wait'
  const cancellable = row.state === 'ok' || row.state === 'away'
  const half = l.durationType === 'half_day_am' || l.durationType === 'half_day_pm'
  const job = person ? [t(jobKey(person.staff.role), { defaultValue: person.staff.role }), person.staff.title].filter(Boolean).join(' · ') : undefined
  const asked = waiting ? daysAgo(t, l.createdAt, today, i18n.language) : undefined
  const span = l.startDate.slice(0, 10) === l.endDate.slice(0, 10) ? format(l.startDate, 'weekday') : t('leaveBoard.decide.span', { from: format(l.startDate, 'weekday'), to: format(l.endDate, 'weekday') })
  const days = half ? t('leaveBoard.decide.halfDay') : t('leaveBoard.decide.schoolDays', { count: row.days, n: n(row.days) })
  const otherNames = [...new Set(row.others.map((o) => o.staffName))]

  const act = async (kind: Mode | 'approve', go: () => Promise<boolean>) => {
    setFailed(null)
    const ok = await go()
    if (!ok) setFailed(kind)
  }

  const away = (o: LeaveRequestResponseDto) => {
    const what = t(leaveTypeKey(o.leaveType, archetype))
    return covers(o, l.startDate.slice(0, 10)) && covers(o, l.endDate.slice(0, 10)) ? t('leaveBoard.decide.awayAll', { type: what }) : t('leaveBoard.decide.awayTill', { type: what, date: range(o.endDate, o.endDate) })
  }

  const footer = canDecide ? (
    mode === 'view' ? (
      waiting || cancellable ? (
        <div className="flex w-full flex-col gap-3">
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {!online ? t('leaveBoard.decide.offline') : waiting ? (otherNames.length ? t('leaveBoard.decide.othersAway', { names: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(otherNames), count: otherNames.length }) : t('leaveBoard.decide.nobodyAway')) : t('leaveBoard.decide.cancelNote', { name: first })}
          </p>
          {waiting ? (
            <div className="grid grid-cols-[auto_1fr] gap-2">
              <Button variant="secondary" size="lg" className="whitespace-nowrap" disabled={busy || !online} onClick={() => setMode('turnDown')}>{t('leaveBoard.do.turnDown')}</Button>
              <Button size="lg" isLoading={busy} disabled={!online} onClick={() => void act('approve', onApprove)}>
                <Check className="h-4 w-4" aria-hidden="true" />
                {half ? t('leaveBoard.decide.approveHalf') : t('leaveBoard.decide.approve', { count: row.days, n: n(row.days) })}
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="lg" disabled={busy || !online} onClick={() => setMode('cancel')}>{t('leaveBoard.do.cancel')}</Button>
          )}
        </div>
      ) : undefined
    ) : (
      <div className="flex w-full flex-col gap-3">
        <Field
          label={mode === 'turnDown' ? t('leaveBoard.look.reason') : t('leaveBoard.look.cancelReason')}
          helperText={t('leaveBoard.decide.reasonSeen', { name: first })}
          required
          controlId="leave-reason"
        >
          <Textarea id="leave-reason" rows={2} autoFocus value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Button variant="secondary" size="lg" onClick={() => { setMode('view'); setText(''); setFailed(null) }}>{t('leaveBoard.do.back')}</Button>
          <Button
            variant="danger"
            size="lg"
            isLoading={busy}
            disabled={!text.trim() || !online}
            onClick={() => void act(mode, () => (mode === 'turnDown' ? onTurnDown(text.trim()) : onCancel(text.trim())))}
          >
            {mode === 'turnDown' ? t('leaveBoard.do.turnDown') : t('leaveBoard.do.cancelConfirm')}
          </Button>
        </div>
      </div>
    )
  ) : waiting ? (
    <p className="m-0 w-full text-sm text-[rgb(var(--text-secondary))]">
      {principal ? (
        <>
          {t('leaveBoard.decide.waitingForA')} <b className="font-semibold text-[rgb(var(--text-primary))]">{principal}</b>{t('leaveBoard.decide.waitingForB')}
        </>
      ) : (
        t('leaveBoard.decide.waitingForPrincipal')
      )}
    </p>
  ) : undefined

  return (
    <Drawer open presentation="auto" size="md" onClose={onClose} closeDisabled={busy} closeLabel={t('staffLook.close')} title={t('leaveBoard.look.label')} footer={footer}>
      <div className="flex flex-col gap-5">
        {failed && (
          <InlineAlert variant="danger">
            {failed === 'approve' ? t('leaveBoard.decide.failApprove', { name: first }) : failed === 'turnDown' ? t('leaveBoard.decide.failTurnDown', { name: first }) : t('leaveBoard.decide.failCancel', { name: first })}
          </InlineAlert>
        )}
        <div className="flex items-center gap-3.5" data-clarity-mask="true">
          <StaffAvatar decorative name={l.staffName || '?'} size="xl" staffId={l.staffId} photoUrl={person?.staff.photoUrl} />
          <div className="min-w-0">
            <p className="m-0 truncate text-lg font-semibold text-[rgb(var(--text-primary))]">{l.staffName}</p>
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{[job, asked && t('leaveBoard.table.asked', { when: asked })].filter(Boolean).join(' · ')}</p>
          </div>
        </div>

        <section className="flex flex-col gap-1" data-clarity-mask="true">
          <p className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{t('leaveBoard.decide.what', { type: typeWord(row), days })}</p>
          <p className="m-0 text-base text-[rgb(var(--text-secondary))]">
            {span}
            {calendar === 'bikram_sambat' && <span className="text-[rgb(var(--text-tertiary))]"> · {range(l.startDate, l.endDate, { calendar: 'gregorian' })}</span>}
          </p>
          {!waiting && (
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
              {t(`leaveBoard.state.${row.state}`)}
              {l.approvedByName && row.state !== 'no' && <> · {t('leaveBoard.look.decidedBy')} {l.approvedByName}</>}
            </p>
          )}
          {l.rejectionReason && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.turnedDown')}: {l.rejectionReason}</p>}
          {l.reason && (
            <>
              <p className="m-0 mt-2 text-sm text-[rgb(var(--text-primary))]">“{l.reason}”</p>
              <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">{t('leaveBoard.decide.reasonWho', { name: first })}</p>
            </>
          )}
        </section>

        <section aria-labelledby="decide-year">
          <h3 id="decide-year" className={H3}>{t('leaveBoard.look.yearT')}</h3>
          <div className={GROUP}>
            <div className={`${ITEM} justify-between text-sm`}>
              <span className="text-[rgb(var(--text-primary))]">
                {year.taken === 0
                  ? t('leaveBoard.look.noneYear')
                  : [t('leaveBoard.decide.taken', { count: year.taken, n: n(year.taken) }), year.byType.map((b) => `${t(leaveTypeKey(b.type, archetype))} ${n(b.days)}`).join(', ')].join(' · ')}
              </span>
              {waiting && <span className="flex-none tabular-nums text-[rgb(var(--text-secondary))]">{t('leaveBoard.decide.withThis', { n: n(year.taken + row.days) })}</span>}
            </div>
          </div>
        </section>

        {touched.length > 0 && (
          <section aria-labelledby="decide-classes">
            <h3 id="decide-classes" className={H3}>{t('leaveBoard.decide.classes')}</h3>
            <div className={GROUP}>
              {touched.map((c) => (
                <div key={c.id} className={ITEM}>
                  <span className="min-w-0">
                    <span className="block text-base text-[rgb(var(--text-primary))]">{c.title}</span>
                    {c.days.map((d) => (
                      <span key={d} className="block text-sm text-[rgb(var(--text-secondary))]">{d}</span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
            {l.substituteStaffName && <p className="m-0 mt-2 text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.decide.cover', { name: l.substituteStaffName })}</p>}
          </section>
        )}

        <section aria-labelledby="decide-away">
          <h3 id="decide-away" className={H3}>{t('leaveBoard.decide.alsoAway')}</h3>
          {row.others.length === 0 ? (
            <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.decide.nobodyAway')}</p>
          ) : (
            <div className={GROUP}>
              {row.others.map((o) => (
                <div key={o.leaveId} className={ITEM} data-clarity-mask="true">
                  <StaffAvatar decorative name={o.staffName || '?'} size="sm" staffId={o.staffId} photoUrl={personOf(o.staffId)?.staff.photoUrl} />
                  <span className="min-w-0">
                    <span className="block text-base text-[rgb(var(--text-primary))]">{o.staffName}</span>
                    <span className="block text-sm text-[rgb(var(--text-secondary))]">{away(o)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </Drawer>
  )
}

