/**
 * The Staff directory's table sheet (P3, plan §7 "Staff directory"). A
 * leader (Principal, VicePrincipal, TenantAdmin) reads Person · Classes ·
 * Today · Last seen with presets by today's state, ticks rows and messages
 * them; whoever gives logins (TenantAdmin) also gets Can't sign in and Give
 * logins. A colleague reads Person · Classes · Active · Work email, no
 * presets, no ticks, never today, leave, mobile or a clock time (D-19, R-64).
 */
import { shownEmail } from '@edforge/types'
import { MessageSquare, Send } from 'lucide-react'
import { Who, type SheetColumn, type TableSheet } from '@edforge/ui'
import { CANT_SIGN_IN_PRESET, classesOf, type ActiveWord, type DayWord, type LastSeen, type PersonRow } from '../../lib/people'
import { ActiveText, ClassesText, DayWordCell, LastSeenText, StaffFace } from './staff-cells'

type T = (key: string, options?: Record<string, unknown>) => string

export interface StaffSheetOptions {
  t: T
  /** The school's leaders (useIsSchoolLead, TenantAdmin included). */
  leader: boolean
  /** Gives logins (TenantAdmin). */
  admin: boolean
  attendanceOn: boolean
  /** The read that says who is in today failed: nothing is said about today. */
  dayUnknown?: boolean
  departments: ReadonlyArray<{ value: string; label: string }>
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
}

const emailsOf = (rows: readonly PersonRow[]) => rows.map((r) => shownEmail(r.staff.email)).filter((e): e is string => !!e)

export function staffSheet(o: StaffSheetOptions): TableSheet<PersonRow> {
  const { t, leader } = o
  const sub = (r: PersonRow) => {
    const classes = classesOf(r)
    return [o.jobOf(r), ...(classes.length ? [classes.join(', ')] : [])].join(' · ')
  }
  const face = (r: PersonRow) => <StaffFace row={r} on={leader ? o.seenOf(r).kind === 'now' : o.activeOf(r) === 'now'} />
  const seen = (r: PersonRow, short?: boolean) => <LastSeenText seen={o.seenOf(r)} name={r.name} onGive={short ? undefined : o.giveOne?.(r)} short={short} />
  const active: SheetColumn<PersonRow> = { id: 'active', label: t('staffDir.col.active'), cell: (r) => <ActiveText word={o.activeOf(r)} /> }
  const classes: SheetColumn<PersonRow> = { id: 'classes', label: t('staffDir.col.classes'), cell: (r) => <ClassesText row={r} known={o.classesKnown} />, quiet: true }
  const today: SheetColumn<PersonRow> = { id: 'today', label: t('staffDir.col.today'), cell: (r) => <DayWordCell row={r} word={o.wordOf(r)} /> }
  const lastSeen: SheetColumn<PersonRow> = { id: 'seen', label: t('staffDir.col.seen'), cell: (r) => seen(r) }
  const email: SheetColumn<PersonRow> = { id: 'email', label: t('staffDir.col.email'), cell: (r) => <span data-clarity-mask="true">{shownEmail(r.staff.email) ?? '—'}</span>, quiet: true }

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
      cell: (r) => <Who face={face(r)} name={r.name} sub={o.jobOf(r)} />,
      sortKey: 'name',
      sortValue: (r) => r.name,
    },
    columns: leader ? (o.dayUnknown ? [classes, lastSeen] : [classes, today, lastSeen]) : [classes, active, email],
    phone: {
      face,
      title: (r) => r.name,
      sub: leader
        ? (r) => (
            <>
              <span className="block truncate">{sub(r)}</span>
              <span className="block truncate">{seen(r, true)}</span>
            </>
          )
        : (r) => (
            <>
              <span className="block truncate">{sub(r)}</span>
              <span className="block truncate">
                <ActiveText word={o.activeOf(r)} short />
              </span>
            </>
          ),
      value: leader && !o.dayUnknown ? (r) => <DayWordCell row={r} word={o.wordOf(r)} /> : undefined,
    },
    card: {
      who: (r) => <Who face={face(r)} name={r.name} sub={o.jobOf(r)} />,
      foot: (r) =>
        leader ? (
          <span className="flex flex-wrap items-center justify-between gap-2">
            {!o.dayUnknown && <DayWordCell row={r} word={o.wordOf(r)} />}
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
            ...(o.dayUnknown ? [] : [{ value: 'in', label: t('staffDir.preset.in') }, { value: 'leave', label: t('staffDir.preset.leave') }]),
            ...(o.attendanceOn && !o.dayUnknown ? [{ value: 'unmarked', label: t('staffDir.preset.unmarked') }] : []),
          ],
          alert: o.admin ? { value: CANT_SIGN_IN_PRESET, label: t('staffDir.preset.cantSignIn') } : undefined,
        }
      : undefined,
    filters: o.departments.length ? [{ key: 'dept', label: t('staffDir.department'), all: t('staffDir.all'), choices: o.departments }] : [],
    bulk: leader ? (o.admin ? [giveLogins, message] : [message]) : undefined,
    rowTap: 'quick',
    quickLook: leader ? ['Classes', 'Work email', 'Here since', 'Today', 'Last seen', 'Leave this year', 'Mobile'] : ['Classes', 'Work email', 'Here since'],
  }
}
