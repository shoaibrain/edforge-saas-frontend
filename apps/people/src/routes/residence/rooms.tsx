/**
 * People › Residence › Rooms and beds (/people/residence/rooms).
 *
 * The residence drawn as it is built, floor by floor around the corridor,
 * where each bed is a person or a free place. A girl or boy's bed opens their
 * record; only a free bed offers Give a bed, and only to the residence head or
 * the organization admin. "From <date>" previews the plan once the stays that
 * have an end are over.
 */
import { useContext, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { BedDouble, BookOpen, KeyRound, Plus } from 'lucide-react'
import { ABACContext, isSampleCapture, useIsTenantAdmin, usePersonas } from '@edforge/abac'
import { useOwnAccount, useResidenceRooms, useResidences, useResidencies, useStaffList } from '@edforge/api-client/hooks'
import { useSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { useDockOwnsSearch, useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, LoadingState, NoAccess, PageHero, PillSelect, SearchPill, Segmented, useIsPhone, type PageHeroPrimary } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess, serverTakesIt } from '../../lib/care-transport/access'
import { byFloor, countPlan, findRooms, gradeSpan, previewFrom, roomPlan, suitsWho, tapBed, type Bed, type Room } from '../../lib/care-transport/rooms'
import { GiveBedSheet } from './GiveBedSheet'
import { ResidenceFrame } from './ResidenceFrame'
import { useHeadTakes } from './useHeadTakes'
import RoomView from './room'
import GiveBedView from './give'
import { useRoll } from './useRoll'

export default function RoomsRoute() {
  // A room is a view of this place, not a place of its own.
  const { residence, room, give, student } = useSearch({ strict: false }) as { residence?: string; room?: string; give?: unknown; student?: string }
  if (give) return <GiveBedView residenceId={residence} studentId={student} />
  return residence && room ? <RoomView key={room} residenceId={residence} roomId={room} /> : <Rooms />
}

function Rooms() {
  const { t } = useTranslation('people')
  useFramePage()
  const schoolId = useActiveSchoolId()
  const user = useContext(ABACContext)?.user
  const account = useOwnAccount(user?.id)
  const staffId = account.data?.staffId
  const admin = useIsTenantAdmin()
  const headTakes = useHeadTakes()
  const residences = useResidences(schoolId)
  const navigate = useNavigate()

  // The server already narrows a residence head to their own residences.
  const open = useMemo(() => (residences.data ?? []).filter((r) => r.isActive), [residences.data])
  const own = open.find((r) => !!staffId && r.wardenStaffIds?.includes(staffId))
  // Being a residence head is a fact on the residence, not a role.
  const personas = usePersonas({ warden: !!own })
  const access = rtAccess('rooms/rooms-beds', personas)
  const [picked, setPicked] = useState<string>()
  // A link from the overview names its residence, and the drawn page has no picker then.
  const { residence: named } = useSearch({ strict: false }) as { residence?: string }
  const linked = open.find((r) => r.residenceId === named)
  const residence = open.find((r) => r.residenceId === picked) ?? linked ?? own ?? open[0]
  const title = t('rooms.title')
  const shell = (body: React.ReactNode, sub?: string, primary?: PageHeroPrimary) => (
    <ResidenceFrame title={title} sub={sub} schoolLine head={<PageHero variant="page" title={title} description={sub} descriptionBelow primary={primary} />}>
      <div className="flex flex-col gap-4">{body}</div>
    </ResidenceFrame>
  )

  if (residences.state === 'loading' || account.state === 'loading') return shell(<LoadingState label={t('rooms.loading')} size="page" />)
  if (residences.state === 'off') return shell(<EmptyState title={t('rooms.off')} />)
  // These beds say where children sleep: anyone not named for this view gets nothing.
  if (residences.state === 'refused' || (residences.state === 'ready' && access === 'none')) return shell(<NoAccess page={title} title={t('rooms.noAccess')} who={t('rooms.who')} />)
  if (residences.state !== 'ready') return shell(<ErrorState title={t('rooms.error')} onRetry={() => void residences.refetch()} />)
  if (!residence || !schoolId) return shell(<EmptyState title={t('rooms.none')} />)

  const canGive = access === 'act' && serverTakesIt(admin, personas, headTakes)
  return (
    <Plan
      key={residence.residenceId}
      schoolId={schoolId}
      residence={residence}
      others={open.length > 1 && !linked ? open : []}
      // Drawn as a page reached from the overview; a residence head starts here.
      back={own && !admin ? undefined : () => void navigate({ href: '/people/residence' })}
      onResidence={setPicked}
      canGive={canGive}
      opensRoom={rtAccess('rooms/room', personas) !== 'none'}
      // A residence head the server does not yet admit is told who does it for now.
      givenBy={access === 'act' ? 'rooms.officeGives' : 'rooms.headsGive'}
      sample={isSampleCapture(() => user?.tenantId)}
      shell={shell}
    />
  )
}

interface PlanProps {
  schoolId: string
  residence: { residenceId: string; name: string; wardenStaffIds?: readonly string[] }
  others: readonly { residenceId: string; name: string }[]
  onResidence: (residenceId: string) => void
  canGive: boolean
  opensRoom: boolean
  back?: () => void
  givenBy: 'rooms.officeGives' | 'rooms.headsGive'
  /** The capture of the sample school, which draws what no read answers yet. */
  sample: boolean
  shell: (body: React.ReactNode, sub?: string, primary?: PageHeroPrimary) => React.ReactElement
}

/** "June": a stay's end is named by its month. */
const monthName = (day: string, language: string) => new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

function Plan({ schoolId, residence, others, onResidence, back, canGive, givenBy, opensRoom, sample, shell }: PlanProps) {
  const { residenceId, name } = residence
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const today = useSchoolToday()
  const date = useSchoolDate()
  const occupancy = useResidenceRooms(schoolId, residenceId)
  const stays = useResidencies(schoolId, { residenceId })
  const students = useRoll(schoolId)
  const [later, setLater] = useState(false)
  const [search, setSearch] = useState('')
  const [floor, setFloor] = useState('all')
  const inDock = useDockOwnsSearch()
  const staff = useStaffList(schoolId, { limit: 200 })
  const [giving, setGiving] = useState<{ room: Room; bed: string }>()

  const from = useMemo(() => previewFrom(stays.data ?? [], today), [stays.data, today])
  const tonight = useMemo(() => (occupancy.data ? roomPlan(occupancy.data, stays.data ?? []) : []), [occupancy.data, stays.data])
  const rooms = useMemo(() => (later && from && occupancy.data ? roomPlan(occupancy.data, stays.data ?? [], from) : tonight), [later, from, occupancy.data, stays.data, tonight])

  const freeRoom = tonight.find((r) => r.beds.some((b) => b.state === 'free'))
  // The header and dock open the task; a free bed on the plan opens the sheet for that bed.
  const give =
    canGive && !later && freeRoom ? () => void navigate({ href: `/people/residence/rooms?give=1&residence=${encodeURIComponent(residenceId)}` }) : undefined
  const found = findRooms(rooms, search)
  useDockPlace(
    rooms.length
      ? {
          shape: 'list',
          kind: 'Room and bed',
          back: back && { label: t('care.title'), onPress: back },
          jobs: give ? { 'Give a bed': { onPress: give, icon: BedDouble } } : {},
          find: { placeholder: t('rooms.findHint'), value: search, onChange: setSearch, matches: found.reduce((n, r) => n + r.beds.length, 0) },
        }
      : null,
  )

  if (occupancy.state === 'loading') return shell(<LoadingState label={t('rooms.loading')} size="page" />)
  if (occupancy.state !== 'ready' || !occupancy.data) return shell(<ErrorState title={t('rooms.error')} onRetry={() => void occupancy.refetch()} />)
  if (rooms.length === 0) return shell(<EmptyState title={t('rooms.noRooms')} />, name)

  const count = countPlan(rooms)
  const soon = tonight.flatMap((r) => r.beds).filter((b) => b.state === 'leaving')
  const soonMonth = soon.length ? monthName(soon.map((b) => b.endsOn as string).sort().at(-1) as string, i18n.language) : ''
  const fromLabel = from ? date.format(from, 'monthDay') : ''
  const lead = later
    ? t('rooms.leadLater', { date: fromLabel, count: count.free })
    : [t('rooms.leadTonight', { count: count.free }), soon.length ? t('rooms.leadSoon', { count: soon.length, month: soonMonth }) : null].filter(Boolean).join(' ')
  const floors = byFloor(rooms)
  const shown = floor === 'all' ? found : found.filter((r) => r.floor === floor)
  const head = staff.rows.find((s) => residence.wardenStaffIds?.includes(s.staffId))
  const fixedOn = (f: string): Fixed[] => [
    ...(f === floors[0]?.floor && head ? [{ title: t('rooms.head'), icon: KeyRound, line: `${head.firstName} ${head.lastSurname}` }] : []),
    // No read answers a residence's common rooms yet.
    ...(sample && f === floors[1]?.floor ? [{ title: t('rooms.study'), icon: BookOpen, line: t('rooms.studyHours') }, { title: t('rooms.restroom') }] : []),
  ]

  const open = (room: Room, bed: Bed) => {
    const tap = tapBed(bed, canGive && !later)
    if (tap.open === 'student') void navigate({ href: `/academics/students/${tap.studentId}` })
    if (tap.open === 'give-bed') setGiving({ room, bed: tap.bed })
  }

  const openRoom = (room: Room) => void navigate({ href: `/people/residence/rooms?residence=${encodeURIComponent(residenceId)}&room=${encodeURIComponent(room.roomId)}` })
  return shell(
    <>
      <h2 className="ef-display m-0 max-w-[32ch] text-phone-title3 leading-7 font-[650] tracking-[-.01em] md:text-phone-title2 md:leading-8">{lead}</h2>
      {from && (
        <Segmented
          className="self-start"
          aria-label={t('rooms.showFor')}
          value={later ? 'later' : 'tonight'}
          onChange={(v) => setLater(v === 'later')}
          options={[{ value: 'tonight', label: t('rooms.tonight') }, { value: 'later', label: t('rooms.from', { date: fromLabel }) }]}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!inDock && <SearchPill value={search} onChange={setSearch} label={t('rooms.find')} placeholder={t('rooms.findHint')} className="w-full max-w-60" />}
        {floors.length > 1 && (
          <PillSelect
            label={t('rooms.floorPill')}
            value={floor}
            onChange={setFloor}
            active={floor !== 'all'}
            options={[{ value: 'all', label: t('rooms.floorAll') }, ...floors.map((f) => ({ value: f.floor, label: f.floor || t('rooms.floorNone') }))]}
          />
        )}
        {others.length > 0 && (
          <PillSelect label={t('rooms.residence')} value={residenceId} onChange={onResidence} options={others.map((r) => ({ value: r.residenceId, label: r.name }))} />
        )}
      </div>
      {shown.length === 0 && <EmptyState title={t('rooms.noMatch')} />}
      {byFloor(shown).map(({ floor: f, rooms: list }) => (
        <Floor key={f} sample={sample} floor={f} rooms={list} fixed={search ? [] : fixedOn(f)} students={students} canGive={canGive && !later} onBed={open} onRoom={opensRoom ? openRoom : undefined} />
      ))}
      {!canGive && <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{t(givenBy)}</p>}
      {giving && (
        <GiveBedSheet
          schoolId={schoolId}
          residenceId={residenceId}
          room={giving.room}
          bed={giving.bed}
          taken={new Set(tonight.flatMap((r) => r.beds.flatMap((b) => (b.studentId ? [b.studentId] : []))))}
          onClose={() => setGiving(undefined)}
        />
      )}
    </>,
    t('rooms.sub', { name, beds: count.beds }),
    give && !inDock ? { label: t('rooms.give'), icon: <BedDouble aria-hidden="true" />, onClick: give } : undefined,
  )
}

type Students = ReadonlyMap<string, { currentGradeLevel?: string; classSection?: string; firstName?: string }>

interface Fixed {
  title: string
  icon?: typeof KeyRound
  line?: string
}

function Floor({ sample, floor, rooms, fixed, students, canGive, onBed, onRoom }: { sample: boolean; floor: string; rooms: Room[]; fixed: Fixed[]; students: Students; canGive: boolean; onBed: (room: Room, bed: Bed) => void; onRoom?: (room: Room) => void }) {
  const { t } = useTranslation('people')
  const free = countPlan(rooms).free
  // What is not a bedroom stands on the plan too, so a floor splits as it is built.
  const places = [
    ...rooms.map((room) => <RoomCard key={room.roomId} sample={sample} room={room} students={students} canGive={canGive} onBed={onBed} onRoom={onRoom} />),
    ...fixed.map((f) => (
      <div key={f.title} className="min-w-0 flex-1 bg-[rgb(var(--background-primary))] p-2.5 text-[rgb(var(--text-secondary))]">
        <b className="text-phone-subhead font-semibold">{f.title}</b>
        {f.line && f.icon && (
          <p className="m-0 mt-2.5 flex items-center gap-1.5 text-phone-footnote">
            <f.icon className="size-4 flex-none" aria-hidden="true" />
            {f.line}
          </p>
        )}
      </div>
    )),
  ]
  const half = Math.ceil(places.length / 2)
  const wing = (list: React.ReactNode[]) => (
    <div className="flex min-w-0 flex-1 flex-col divide-y divide-[rgb(var(--separator))] md:flex-row md:divide-x md:divide-y-0">
      {list}
    </div>
  )
  return (
    <section aria-label={floor ? t('rooms.floor', { floor }) : t('rooms.allRooms')} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="ef-display m-0 mx-1 text-lg font-semibold leading-6.5 text-[rgb(var(--text-primary))]">{floor ? t('rooms.floor', { floor }) : t('rooms.allRooms')}</h2>
        <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">
          {t('rooms.range', { first: rooms[0].name, last: rooms[rooms.length - 1].name, free: free ? t('rooms.freeCount', { n: free }) : t('rooms.full') })}
        </span>
      </div>
      <div className="flex overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] md:flex-col">
        {wing(places.slice(0, half))}
        <div aria-hidden="true" className="flex w-6.5 flex-none items-center justify-center bg-[rgb(var(--background-primary))] text-xs text-[rgb(var(--text-secondary))] md:h-7.5 md:w-auto md:justify-start md:px-3.5">
          <span className="[writing-mode:vertical-rl] md:[writing-mode:horizontal-tb]">{t('rooms.corridor')}</span>
          <span className="ms-auto hidden md:inline">{t('rooms.stairs')}</span>
        </div>
        {wing(places.slice(half))}
      </div>
    </section>
  )
}

function RoomCard({ sample, room, students, canGive, onBed, onRoom }: { sample: boolean; room: Room; students: Students; canGive: boolean; onBed: (room: Room, bed: Bed) => void; onRoom?: (room: Room) => void }) {
  const { t } = useTranslation('people')
  const free = room.beds.filter((b) => b.state === 'free').length
  const span = gradeSpan(room)
  const who = suitsWho(room)
  const rule = span ? t(span[0] === span[1] ? `rooms.rule.${who}One` : `rooms.rule.${who}Many`, { from: span[0], to: span[1] }) : null
  const phone = useIsPhone()
  // A phone's bed is too narrow for the sentence: it says the grades only.
  const suits = span ? t(span[0] === span[1] ? (phone ? 'rooms.forGradeOne' : `rooms.suits.${who}One`) : phone ? 'rooms.forGradeMany' : `rooms.suits.${who}Many`, { from: span[0], to: span[1] }) : null
  return (
    <div className="min-w-0 flex-1 px-2 pt-2.5 pb-3 md:px-2.5">
      <div className="flex items-baseline justify-between gap-1.5">
        {onRoom ? (
          <a href={`/people/residence/rooms?room=${encodeURIComponent(room.roomId)}`} onClick={(e) => { e.preventDefault(); onRoom(room) }} aria-label={t('rooms.openRoom', { room: room.name })} className="text-phone-subhead font-semibold text-[rgb(var(--tint-ink))] no-underline underline-offset-3 hover:underline">{room.name}</a>
        ) : (
          <b className="text-phone-subhead font-semibold text-[rgb(var(--tint-ink))]">{room.name}</b>
        )}
        <span className={free ? 'text-xs font-semibold text-[rgb(var(--tint-ink))]' : 'text-xs text-[rgb(var(--text-secondary))]'}>{free ? t('rooms.freeCount', { n: free }) : t('rooms.full')}</span>
      </div>
      {rule && <p className="m-0 text-xs leading-4 text-[rgb(var(--text-secondary))]">{rule}</p>}
      <div className="mt-2 grid grid-cols-2 gap-1 md:gap-1.5">
        {room.beds.map((bed) => (
          <BedCell key={bed.bed} sample={sample} bed={bed} suits={suits} off={room.outOfUse} student={bed.studentId ? students.get(bed.studentId) : undefined} canGive={canGive} onPress={() => onBed(room, bed)} />
        ))}
      </div>
    </div>
  )
}

const CELL = 'relative flex min-h-23 flex-col items-center justify-start gap-0.5 rounded-[var(--radius-md)] px-0.5 pt-4 pb-1.5 text-center text-xs'
const Pillow = () => <span aria-hidden="true" className="absolute top-1.5 h-1.5 w-6 rounded-full bg-[rgb(var(--text-primary)/0.14)]" />

function BedCell({ sample, bed, suits, off, student, canGive, onPress }: { sample: boolean; bed: Bed; suits: string | null; off?: { reason: string; until?: string }; student?: { currentGradeLevel?: string; classSection?: string; firstName?: string }; canGive: boolean; onPress: () => void }) {
  const { t, i18n } = useTranslation('people')
  const date = useSchoolDate()
  if (bed.state === 'out-of-use') {
    const why = off?.reason ? off.reason.charAt(0).toLocaleLowerCase(i18n.language) + off.reason.slice(1) : ''
    return (
      <div className={`${CELL} justify-center border border-[rgb(var(--separator))] text-[rgb(var(--text-secondary))] [background:repeating-linear-gradient(135deg,transparent_0_6px,rgb(var(--text-primary)/0.07)_6px_7px)]`}>
        <Pillow />
        <span>{t('rooms.bed', { n: bed.bed })}</span>
        <span>
          {!why ? t('rooms.outOfUse') : off?.until ? t('rooms.outOfUseUntil', { reason: why, date: date.format(off.until, 'monthDay') }) : t('rooms.outOfUseFor', { reason: why })}
        </span>
      </div>
    )
  }
  if (bed.state === 'free') {
    const words = <><Pillow /><b className="inline-flex items-center gap-0.5 text-phone-footnote font-semibold text-[rgb(var(--tint-ink))]"><Plus className="size-3.5" aria-hidden="true" />{t('rooms.freeBed')}</b>{suits && <span className="text-[rgb(var(--tint-ink))]">{suits}</span>}</>
    return canGive ? (
      <button type="button" onClick={onPress} aria-label={[t('rooms.freeLabel', { n: bed.bed }), suits, t('rooms.freeGive')].filter(Boolean).join('. ') + '.'} className={`${CELL} justify-center border-2 border-[rgb(var(--text-tertiary))]`}>{words}</button>
    ) : (
      <div className={`${CELL} justify-center border-2 border-[rgb(var(--text-tertiary))]`}>{words}</div>
    )
  }
  const grade = student?.currentGradeLevel ? t('rooms.grade', { grade: [student.currentGradeLevel, student.classSection].filter(Boolean).join(' ') }) : ''
  const leaving = bed.state === 'leaving' && bed.endsOn ? t('rooms.leaves', { month: monthName(bed.endsOn, i18n.language) }) : ''
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={[bed.studentName, grade, t('rooms.bedIn', { n: bed.bed }), leaving && (sample ? 'leaves after graduation' : leaving.charAt(0).toLocaleLowerCase(i18n.language) + leaving.slice(1))].filter(Boolean).join(', ')}
      data-clarity-mask="true" className={`${CELL} ${leaving ? 'border border-[rgb(var(--state-warning-fg))]' : 'hover:bg-[rgb(var(--background-tertiary))]'}`}>
      <Pillow />
      <Avatar decorative name={bed.studentName} size="sm" />
      <b className="text-phone-footnote font-semibold text-[rgb(var(--text-primary))]">{student?.firstName ?? bed.studentName?.split(' ')[0]}</b>
      {grade && <span className="text-[rgb(var(--text-secondary))]">{grade}</span>}
      {leaving && <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{leaving}</span>}
    </button>
  )
}
