/**
 * The Staff list's table sheet (design 2.0.1, people-staff-staff). A leader
 * (Principal, VicePrincipal, TenantAdmin) reads Person · Classes · Today ·
 * Last seen with the day's presets (All, In today, Away, Not marked), ticks
 * rows and messages them; Away turns the columns into Person · Away ·
 * Classes go to · Back.
 * Whoever gives logins (TenantAdmin) also gets Can't sign in and Give logins.
 * A colleague reads Person · Classes · Active · Work email, no presets, no
 * ticks, never today, leave, mobile or a clock time (D-19, R-64).
 */
import type { ReactNode } from 'react'
import { shownEmail } from '@edforge/types'
import { MessageSquare, Send } from 'lucide-react'
import { Who, cn, type SheetColumn, type TableSheet } from '@edforge/ui'
import { CANT_SIGN_IN_PRESET, classesOf, type ActiveWord, type DayWord, type LastSeen, type PersonRow, type StaffCover, type StaffPreset } from '../../lib/people'
import { ActiveText, ClassesText, CoverText, DayWordCell, LastSeenText, StaffFace } from './staff-cells'

type T = (key: string, options?: Record<string, unknown>) => string

export interface StaffSheetOptions {
  t: T
  /** The school's leaders (useIsSchoolLead, TenantAdmin included). */
  leader: boolean
  /** Gives logins (TenantAdmin). */
  admin: boolean
  attendanceOn: boolean
  /** The school is shut today: the list says nothing about who is in. */
  dayOff?: boolean
  /** The read that says who is in today failed: nothing is said about today. */
  dayUnknown?: boolean
  departments: ReadonlyArray<{ value: string; label: string }>
  /** Department stays when the list could not be read, so its departments are unknown. */
  keepDepartment?: boolean
  jobOf: (row: PersonRow) => string
  wordOf: (row: PersonRow) => DayWord
  seenOf: (row: PersonRow) => LastSeen
  activeOf: (row: PersonRow) => ActiveWord | undefined
  /** Whether the classrooms were read: a role without the Academics view reads none, and says nothing rather than None. */
  classesKnown: boolean
  /** "Give one" beside No login yet, on the rows the server would give one to. */
  giveOne?: (row: PersonRow) => (() => void) | undefined
  /** Rows of the selection that can be given a login. */
  loginable: (rows: readonly PersonRow[]) => PersonRow[]
  onGiveLogins: (rows: PersonRow[]) => void
  onMessage: (emails: string[]) => void
  /** The pressed preset: Away changes the columns, Not marked offers Mark in. */
  preset?: StaffPreset
  /** Away rows: the kind of absence and when they are back, in words. */
  awayLine: (row: PersonRow) => string
  awayKind: (row: PersonRow) => string
  backWords: (row: PersonRow) => string
  /** Who has an away person's classes today, from the school's timetable. */
  coverOf: (row: PersonRow) => StaffCover | undefined
  /** Mark in on a Not marked row, for whoever takes staff attendance; nothing on other rows. */
  markIn?: (row: PersonRow, inRow?: boolean) => ReactNode
}

/** One line where it fits; where it can't, it breaks before the @ and never inside a word. */
function Email({ value }: { value: string | undefined }) {
  if (!value) return <span>—</span>
  const at = value.indexOf('@')
  return (
    <span data-clarity-mask="true" className="whitespace-normal">
      {value.slice(0, at)}
      <wbr />
      {value.slice(at)}
    </span>
  )
}

const emailsOf = (rows: readonly PersonRow[]) => rows.map((r) => shownEmail(r.staff.email)).filter((e): e is string => !!e)

export function staffSheet(o: StaffSheetOptions): TableSheet<PersonRow> {
  const { t, leader } = o
  const sub = (r: PersonRow) => {
    const classes = classesOf(r)
    return [o.jobOf(r), ...(classes.length ? [classes.join(', ')] : [])].join(' · ')
  }
  const face = (r: PersonRow) => <StaffFace row={r} on={leader ? o.seenOf(r).kind === 'now' : o.activeOf(r) === 'now'} />
  const seen = (r: PersonRow, short?: boolean) => <LastSeenText seen={o.seenOf(r)} name={r.name} onGive={short ? undefined : o.giveOne?.(r)} short={short} dot={false} />
  const active: SheetColumn<PersonRow> = { id: 'active', label: t('staffDir.col.active'), cell: (r) => <ActiveText word={o.activeOf(r)} short /> }
  const classes: SheetColumn<PersonRow> = { id: 'classes', label: t('staffDir.col.classes'), cell: (r) => <span className="inline-block w-max max-w-44"><ClassesText row={r} known={o.classesKnown} /></span>, quiet: true }
  const unmarked = o.preset === 'unmarked'
  const away = o.preset === 'leave'
  const today: SheetColumn<PersonRow> = {
    id: 'today',
    label: t('staffDir.col.today'),
    cell: (r) =>
      unmarked && o.markIn ? (
        <span className="inline-flex flex-wrap items-start gap-2">
          <DayWordCell row={r} word={o.wordOf(r)} />
          {o.markIn(r)}
        </span>
      ) : (
        <DayWordCell row={r} word={o.wordOf(r)} />
      ),
  }
  const awayCol: SheetColumn<PersonRow> = { id: 'away', label: t('staffDir.col.away'), cell: (r) => o.awayKind(r), quiet: true }
  const goesTo: SheetColumn<PersonRow> = { id: 'goesTo', label: t('staffDir.col.goesTo'), cell: (r) => <span className="inline-block w-max max-w-42 py-0.5 touch:max-w-52"><CoverText cover={o.coverOf(r)} /></span> }
  const back: SheetColumn<PersonRow> = { id: 'back', label: t('staffDir.col.back'), cell: (r) => o.backWords(r), quiet: true }
  const lastSeen: SheetColumn<PersonRow> = { id: 'seen', label: t('staffDir.col.seen'), cell: (r) => seen(r) }
  const email: SheetColumn<PersonRow> = { id: 'email', label: t('staffDir.col.email'), cell: (r) => <Email value={shownEmail(r.staff.email)} />, quiet: true }

  const message = {
    id: 'message',
    label: () => t('staffDir.bulk.message'),
    icon: <MessageSquare className="h-4 w-4" aria-hidden="true" />,
    primary: !o.admin,
    disabledReason: (rows: readonly PersonRow[]) => (emailsOf(rows).length ? undefined : t('staffDir.bulk.noEmail')),
    run: (rows: readonly PersonRow[]) => o.onMessage(emailsOf(rows)),
  }
  const giveLogins = {
    id: 'giveLogins',
    label: () => t('staffDir.bulk.giveLogins'),
    icon: <Send className="h-4 w-4" aria-hidden="true" />,
    primary: true,
    disabledReason: (rows: readonly PersonRow[]) => (o.loginable(rows).length ? undefined : t('staffDir.bulk.noneToGive')),
    run: (rows: readonly PersonRow[]) => o.onGiveLogins(o.loginable(rows)),
  }

  return {
    id: `people.staff.${o.admin ? 'admin' : leader ? 'leader' : 'colleague'}`,
    job: leader
      ? { brings: 'Who is here, who is away, who cannot sign in', decides: 'Who to ask about cover, who needs a login', next: 'Open the person, record leave, give logins, message' }
      : { brings: 'Find a colleague', decides: 'Who to message', next: 'Message them' },
    label: t('staffList.title'),
    noun: t('staffDir.noun'),
    rowId: (r) => r.id,
    lead: {
      id: 'person',
      label: t('staffDir.col.person'),
      name: (r) => r.name,
      // A long job wraps, so the table stays inside its card and no column folds away beside the quick look.
      cell: (r) => <Who face={face(r)} name={r.name} sub={<span className="block max-w-40 whitespace-normal">{o.jobOf(r)}</span>} />,
    },
    columns: leader ? (away ? [awayCol, goesTo, back] : o.dayOff || o.dayUnknown ? [classes, lastSeen] : [classes, today, lastSeen]) : [classes, active, email],
    phone: {
      face,
      title: (r) => r.name,
      href: (r) => `/people/staff/${encodeURIComponent(r.id)}`,
      sub: away
        ? (r) => (
            <>
              <span className="block">{o.awayLine(r)}</span>
              <span className="block py-0.5">
                <CoverText cover={o.coverOf(r)} />
              </span>
            </>
          )
        : unmarked && o.markIn
          ? (r) => (
              <>
                <span className="block">{sub(r)}</span>
                <span className="block">{o.markIn!(r, true)}</span>
              </>
            )
          : leader
        ? (r) => (
            <>
              <span className="block">{sub(r)}</span>
              <span className={cn('block text-sm leading-4.5 text-text-primary', o.preset === CANT_SIGN_IN_PRESET ? '[&_[data-tone]]:leading-4.5' : '[&_[data-tone]]:leading-5.5')}>{seen(r, true)}</span>
            </>
          )
        : (r) => (
            <>
              <span className="block">{sub(r)}</span>
              <span className="block text-sm leading-4.5 text-text-primary">
                <ActiveText word={o.activeOf(r)} short />
              </span>
            </>
          ),
      value: leader && !away && !o.dayOff && !o.dayUnknown ? (r) => <span className={cn('[&_[data-tone]]:leading-5.5', o.preset === 'unmarked' && '[&>span]:leading-5.5')}><DayWordCell row={r} word={o.wordOf(r)} /></span> : undefined,
    },
    card: {
      who: (r) => <Who face={face(r)} name={r.name} sub={o.jobOf(r)} />,
      foot: (r) =>
        leader ? (
          <span className="flex flex-wrap items-center justify-between gap-2">
            {!o.dayOff && !o.dayUnknown && <DayWordCell row={r} word={o.wordOf(r)} />}
            <span className="text-sm">{seen(r, true)}</span>
          </span>
        ) : (
          <span className="flex flex-wrap items-center justify-between gap-2">
            <ClassesText row={r} known={o.classesKnown} />
            <span className="text-sm">
              <ActiveText word={o.activeOf(r)} short />
            </span>
          </span>
        ),
    },
    search: { placeholder: t('staffDir.search') },
    presets: leader
      ? {
          key: 'show',
          all: t('staffDir.all'),
          choices: [
            ...(o.dayOff || o.dayUnknown ? [] : [{ value: 'in', label: t('staffDir.preset.in') }]),
            // Away stays on a day off: it is where a leader reads the leave and the cover.
            ...(o.dayUnknown ? [] : [{ value: 'leave', label: t('staffDir.preset.away') }]),
            ...(o.attendanceOn && !o.dayUnknown ? [{ value: 'unmarked', label: t('staffDir.preset.unmarked') }] : []),
          ],
          alert: o.admin ? { value: CANT_SIGN_IN_PRESET, label: t('staffDir.preset.cantSignIn'), dot: true } : undefined,
        }
      : undefined,
    filters: o.departments.length || o.keepDepartment ? [{ key: 'dept', label: t('staffDir.department'), all: t('staffDir.all'), choices: o.departments }] : [],
    bulk: leader ? (o.admin ? [giveLogins, message] : [message]) : undefined,
    rowTap: 'quick',
    quickLook: leader ? ['Classes', 'Work email', 'Here since', ...(away ? ['Away', 'Classes go to'] : ['Today']), 'Last seen', 'Leave this year', 'Mobile'] : ['Classes', 'Work email', 'Here since', 'Active'],
  }
}
