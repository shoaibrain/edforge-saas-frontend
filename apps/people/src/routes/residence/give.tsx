/**
 * Give a student a bed, a view of Rooms and beds (?give=1): who, where, and
 * what follows from it, in the order a residence head thinks. The button names
 * the result. The server takes a new stay from the administration only.
 */
import { useContext, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { MessageSquare, ListChecks, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { ABACContext, isSampleCapture, useIsTenantAdmin, usePersonas } from '@edforge/abac'
import { useGiveBed, useOwnAccount, useResidenceRooms, useResidences, useStudentList } from '@edforge/api-client/hooks'
import { useAllStaff } from '../../hooks/useAllStaff'
import { useSchoolToday } from '@edforge/date-utils'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import {
  Avatar, EmptyState, ErrorState, LoadingState, NoAccess, PageHead, RecordGroup, RecordRow, SearchPill,
  TaskCommit, TaskHint, TaskLayout, TaskPage, TaskStep, useIsPhone, useMediaQuery, useTaskFrame,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { readApiError } from '@edforge/api-client/errors'
import { rtAccess, serverTakesIt } from '../../lib/care-transport/access'
import { bedCandidates, gradeSpan, roomPlan, suitsWho, type Room } from '../../lib/care-transport/rooms'
import { useRoll } from './useRoll'
import { HostelFeeLine } from './HostelFeeLine'
import { useHeadTakes } from './useHeadTakes'

export default function GiveBedView({ residenceId, studentId }: { residenceId?: string; studentId?: string }) {
  const { t } = useTranslation('people')
  const schoolId = useActiveSchoolId()
  const user = useContext(ABACContext)?.user
  const account = useOwnAccount(user?.id)
  const staffId = account.data?.staffId
  const admin = useIsTenantAdmin()
  const headTakes = useHeadTakes()
  const residences = useResidences(schoolId)
  const open = useMemo(() => (residences.data ?? []).filter((r) => r.isActive), [residences.data])
  const own = open.find((r) => !!staffId && r.wardenStaffIds?.includes(staffId))
  const residence = open.find((r) => r.residenceId === residenceId) ?? own ?? open[0]
  const personas = usePersonas({ warden: !!own })
  const access = rtAccess('rooms/allocate', personas)

  useTaskFrame({ title: t('give.title') })
  useDockPlace({ shape: 'task', kind: 'Room and bed' })

  const page = (body: React.ReactNode) => <TaskPage>{body}</TaskPage>
  if (residences.state === 'loading' || account.state === 'loading') return page(<LoadingState label={t('rooms.loading')} size="page" />)
  if (residences.state === 'off') return page(<EmptyState title={t('rooms.off')} />)
  if (residences.state === 'refused' || (residences.state === 'ready' && (access !== 'act' || !serverTakesIt(admin, personas, headTakes)))) {
    return page(<NoAccess page={t('give.title')} title={t('give.noAccess')} who={t('give.who')} />)
  }
  if (residences.state !== 'ready') return page(<ErrorState title={t('rooms.error')} onRetry={() => void residences.refetch()} />)
  if (!residence || !schoolId) return page(<EmptyState title={t('rooms.none')} />)
  return <Give key={residence.residenceId} schoolId={schoolId} residence={residence} studentId={studentId} sample={isSampleCapture(() => user?.tenantId)} />
}

interface GiveProps {
  schoolId: string
  residence: { residenceId: string; name: string; wardenStaffIds?: readonly string[] }
  studentId?: string
  sample: boolean
}

interface Choice {
  room: Room
  bed: string
  suits: boolean
}

function Give({ schoolId, residence, studentId, sample }: GiveProps) {
  const { t } = useTranslation('people')
  const navigate = useNavigate()
  const today = useSchoolToday()
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const occupancy = useResidenceRooms(schoolId, residence.residenceId)
  const students = useRoll(schoolId)
  const staff = useAllStaff(schoolId)
  const [picked, setPicked] = useState(studentId)
  const [search, setSearch] = useState('')
  const [bedKey, setBedKey] = useState<string>()
  const [failed, setFailed] = useState<string>()
  const found = useStudentList(schoolId, { search: search.trim() || undefined, include: ['classSection'], limit: 50 })
  const give = useGiveBed(schoolId)

  const rooms = useMemo(() => (occupancy.data ? roomPlan(occupancy.data, []) : []), [occupancy.data])
  const taken = useMemo(() => new Set(rooms.flatMap((r) => r.beds.flatMap((b) => (b.studentId ? [b.studentId] : [])))), [rooms])
  const free = rooms.flatMap((room) => room.beds.filter((b) => b.state === 'free').map((b) => ({ room, bed: b.bed })))

  const student = picked ? students.get(picked) : undefined
  const first = student?.firstName ?? ''
  const name = student ? `${student.firstName} ${student.lastName}` : ''
  const gradeOf = (s: { currentGradeLevel?: string; classSection?: string }) => (s.currentGradeLevel ? t('rooms.grade', { grade: [s.currentGradeLevel, s.classSection].filter(Boolean).join(' ') }) : '')
  // Only rooms the student may sleep in, those that suit their grade first.
  const choices: Choice[] = student
    ? free.flatMap((c) => bedCandidates([student], c.room, new Set()).map((x) => ({ ...c, suits: x.suits }))).sort((a, b) => Number(b.suits) - Number(a.suits))
    : []
  const choice = choices.find((c) => `${c.room.roomId}:${c.bed}` === bedKey) ?? choices[0]
  const where = choice ? { room: choice.room.name, bed: choice.bed } : undefined

  const back = () => void navigate({ href: '/people/residence/rooms' })
  const save = async () => {
    if (!choice || !picked || give.isPending) return
    setFailed(undefined)
    try {
      const stay = await give.mutateAsync({ residenceId: residence.residenceId, roomId: choice.room.roomId, bed: choice.bed, studentId: picked, startDate: today })
      toast.success(stay.warnings?.length ? t('rooms.givenOutside') : t('rooms.given'))
      back()
    } catch (error) {
      setFailed(readApiError(error).message || t('rooms.giveFailed'))
    }
  }

  const desktop = !phone && !touch
  const sub = t('give.sub', { name: residence.name, count: free.length })
  if (occupancy.state === 'loading') return <TaskPage><LoadingState label={t('rooms.loading')} size="page" /></TaskPage>
  if (occupancy.state !== 'ready') return <TaskPage><ErrorState title={t('rooms.error')} onRetry={() => void occupancy.refetch()} /></TaskPage>

  const roomRule = (room: Room) => {
    const span = gradeSpan(room)
    const who = suitsWho(room)
    return span ? t(span[0] === span[1] ? `rooms.rule.${who}One` : `rooms.rule.${who}Many`, { from: span[0], to: span[1] }) : ''
  }
  const sharing = (room: Room) => room.beds.flatMap((b) => (b.studentName ? [b.studentName] : []))
  const faces = (room: Room) => (
    <span className="grid flex-none grid-cols-2 gap-0.5" data-clarity-mask="true">
      {room.beds.map((b) =>
        b.studentName ? <Avatar key={b.bed} decorative name={b.studentName} size="xs" /> : <span key={b.bed} aria-hidden="true" className="size-6 rounded-full border border-dashed border-[rgb(var(--text-tertiary))]" />,
      )}
    </span>
  )

  const next = (
    <div className="flex flex-col gap-2">
    <RecordGroup aria-label={t('give.next')} className="mb-0">
      {/* No read says what the fee will be, or that a family is told. */}
      {sample && <RecordRow lead={<Wallet aria-hidden="true" className="size-4.5 flex-none" />} title={t('give.feeTitle')} sub={t('give.feeSample')} />}
      {sample && <RecordRow lead={<MessageSquare aria-hidden="true" className="size-4.5 flex-none" />} title={t('give.parentTitle')} sub={t('give.parentSample')} />}
      <RecordRow
        lead={<ListChecks aria-hidden="true" className="size-4.5 flex-none" />}
        title={t('give.rollTitle')}
        sub={where ? t('give.rollSub', { room: where.room }) : t('give.rollLater')}
      />
    </RecordGroup>
      {!sample && <HostelFeeLine schoolId={schoolId} residenceId={residence.residenceId} />}
    </div>
  )

  const head = staff.rows.find((s) => residence.wardenStaffIds?.includes(s.staffId))
  const side = (
    <div className="flex flex-col gap-3">
      {!choice ? (
        <RecordGroup heading={t('give.freeTonight')} className="mb-0">
          {free.map((c) => (
            <RecordRow key={`${c.room.roomId}:${c.bed}`} lead={faces(c.room)} title={t('give.roomBed', { room: c.room.name, bed: c.bed })} sub={roomRule(c.room)} />
          ))}
        </RecordGroup>
      ) : (
        <>
          <p className="ef-display m-0 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{t('give.sentence', { name: first, room: choice.room.name, bed: choice.bed })}</p>
          <div className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-3" data-clarity-mask="true">
            <b className="text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{choice.room.name}</b>
            <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-xs">
              {choice.room.beds.map((b) => {
                const own = b.bed === choice.bed
                const who = own ? first : b.studentName?.split(' ')[0]
                const sleeper = own ? student : b.studentId ? students.get(b.studentId) : undefined
                return (
                  <div key={b.bed} className={`flex min-h-23 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] ${own ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-primary))]'}`}>
                    {who ? <Avatar decorative name={own ? name : b.studentName} size="sm" /> : null}
                    <b className="text-phone-footnote font-semibold">{who ?? t('rooms.bed', { n: b.bed })}</b>
                    {who && sleeper && <span className="text-[rgb(var(--text-secondary))]">{gradeOf(sleeper)}</span>}
                  </div>
                )
              })}
            </div>
          </div>
          {head && (
            <RecordGroup aria-label={t('room.head')} className="mb-0">
              <RecordRow title={t('give.onDuty', { name: `${head.firstName} ${head.lastSurname}` })} />
            </RecordGroup>
          )}
        </>
      )}
      {!phone && (
        <>
          <h2 className="m-0 mx-4 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{t('give.whenSaved')}</h2>
          {next}
        </>
      )}
    </div>
  )

  return (
    <TaskPage>
      {desktop && <PageHead back={{ label: t('rooms.title'), onPress: back }} title={t('give.title')} sub={sub} />}
      <TaskLayout side={phone ? undefined : side}>
        <TaskStep
          id="give-who"
          n={1}
          done={!!student}
          title={t('give.stepWho')}
          className={student ? '[&>div]:mb-0' : undefined}
          value={
            student ? (
              <>
                <span data-clarity-mask="true">{[name, gradeOf(student)].filter(Boolean).join(' · ')}</span>
                <button type="button" className="ef-btn plain ms-2" onClick={() => { setPicked(undefined); setBedKey(undefined) }}>{t('give.change')}</button>
              </>
            ) : undefined
          }
        >
          {!student && (
            <>
              <SearchPill value={search} onChange={setSearch} label={t('give.student')} placeholder={t('rooms.typeName')} />
              <RecordGroup aria-label={t('give.student')} className="mb-0 mt-2">
                {found.rows.filter((s) => !taken.has(s.studentId)).slice(0, 6).map((s) => (
                  <RecordRow key={s.studentId} lead={<Avatar decorative name={`${s.firstName} ${s.lastName}`} size="md" />} title={<span data-clarity-mask="true">{s.firstName} {s.lastName}</span>} sub={gradeOf(s)} onPress={() => setPicked(s.studentId)} />
                ))}
              </RecordGroup>
            </>
          )}
        </TaskStep>
        <TaskStep id="give-where" n={2} title={t('give.stepWhere')}>
          {!student ? (
            <TaskHint>{t('give.afterStudent')}</TaskHint>
          ) : !choices.length ? (
            <TaskHint>{t('give.noBed')}</TaskHint>
          ) : (
            <>
              <div role="radiogroup" aria-label={t('give.freeBeds')} className="flex flex-col gap-1">
                {choices.map((c) => {
                  const on = c === choice
                  return (
                    <button
                      key={`${c.room.roomId}:${c.bed}`}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setBedKey(`${c.room.roomId}:${c.bed}`)}
                      className={`flex w-full items-center gap-3 rounded-[var(--radius-md)] border-0 p-2 text-left font-sans ${on ? 'bg-[rgb(var(--tint-soft))]' : 'bg-transparent'}`}
                    >
                      {faces(c.room)}
                      <span className="min-w-0 flex-1">
                        <span className="block text-phone-subhead text-[rgb(var(--text-primary))]">
                          {t('give.roomBed', { room: c.room.name, bed: c.bed })}
                          {on && c.suits && <span className="text-[rgb(var(--text-secondary))]"> · {t('give.suits')}</span>}
                        </span>
                        <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]" data-clarity-mask="true">
                          {[roomRule(c.room), sharing(c.room).length ? t('give.with', { names: sharing(c.room).map((n) => n.split(' ')[0]).join(', ') }) : ''].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <TaskHint className="mt-2">{t('give.freeCount', { count: free.length })}</TaskHint>
            </>
          )}
        </TaskStep>
        {phone && (
          <>
            {side}
            <TaskStep id="give-next" n={3} title={t('give.next')}>{next}</TaskStep>
          </>
        )}
      </TaskLayout>
      <TaskCommit
        outcome={where && name ? <><b>{name}</b> · {t('give.fromTonight', { room: where.room })}</> : t('give.pickStudent')}
        wayOut={{ label: t('give.cancel'), onPress: back }}
        quiet={desktop ? { label: t('give.cancel'), onPress: back } : undefined}
        commit={
          where && name
            ? { label: t('give.commit', { name: first, bed: where.bed, room: where.room }), onPress: () => void save() }
            : { label: t('rooms.give'), enabled: false, onPress: () => undefined }
        }
        busy={give.isPending ? t('give.saving') : undefined}
        failed={failed}
      />
    </TaskPage>
  )
}
