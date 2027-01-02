/**
 * A parent's page for one of their children (route /academics/students/$studentId,
 * approved screen academics/students/record.html, persona parent). Behind `acadChildPage`.
 *
 * Every read is held until the child is one the server lists as this parent's own.
 * Only what the drawing names is put on screen, and a row with no family read behind it is left out.
 */
import { useEffect, type ReactNode } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import type { StudentProfileResponseDto, StudentResponseDto } from '@aibrains/shared-types'
import { useAcadFlag } from '@edforge/abac'
import { useRecipients, useStudentLeave } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { useDockPlace } from '@edforge/config/dock-place'
import { addIsoDays, billingPeriodName, formatSchoolDate, localDigits, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import { Avatar, Button, GroupedList, ListRow, PageSchoolLine, Skeleton, cn, focusRing, useConversationDevice } from '@edforge/ui'
import { MessageCircle, Wallet } from 'lucide-react'
import { useAppStore } from '../../stores/app.store'
import { useAuthStore } from '../../stores/auth.store'
import { useSettings, useShell } from '../../lib/shell-context'
import { apiGet } from '../../lib/api'
import { usePortalRequest } from '../../lib/portal-role'
import { useStudentSections } from '../../hooks/useStudentSections'
import { useStudentClasswork } from '../../hooks/useStudentClasswork'
import { useAllStudentInvoices } from '../../hooks/useAllStudentInvoices'
import { usePortalStudentAttendance } from '../../hooks/usePortalStudentAttendance'
import { usePortalCurrentAcademicYear, usePortalGradingPeriods } from '../../hooks/usePortalCurrentAcademicYear'
import { usePortalCalendarDates } from '../../hooks/usePortalCalendarDates'
import { usePublishedCards } from '../../hooks/usePortalScores'
import { useParentChildren, type ChildProfile } from '../../hooks/useParentChildren'
import { RequirePermission } from '../../components/secure/RequirePermission'
import { PortalRoleProvider } from '../../lib/portal-role'
import { PortalAccessError } from '../portal-shared/PortalAccessError'
import { useChildNotes } from '../../hooks/useChildNotes'
import { NotesView, useNoteTime, useNotesLine } from './child-notes'

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`

const dayOf = (day: string, language: string) => formatSchoolDate(day, 'monthDay', { language })
/** "Thu, Feb 11". */
const shortDayOf = (day: string, language: string) =>
  `${new Intl.DateTimeFormat(language === 'ne' ? 'ne-NP' : 'en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))}, ${dayOf(day, language)}`
/** A month paid to in the last year needs no year: "paid through December". */
const recentPeriod = (period: string, dueDate: string, today: string) => (daysBetween(dueDate.slice(0, 10), today) < 330 ? period.replace(/\s[\d०-९]{4}$/, '') : period)

// The record drawing's groups and row text (record.js .rsec, .li .tline, .subl).
const GROUP = '[&>h2]:mx-4 [&>h2]:px-0 [&>ul]:divide-y-0 [&>ul>li+li]:border-t [&>ul>li+li]:border-separator'
const NOW = cn(GROUP, '[&>ul]:bg-[color-mix(in_srgb,rgb(var(--state-warning-mark))_10%,rgb(var(--background-secondary)))]')
const rowTitle = (text: ReactNode, weight = 'font-medium') => <span className={cn('text-base leading-[1.4] phone:text-base', weight)}>{text}</span>
const rowLine = (text: ReactNode, tone = 'text-[rgb(var(--text-secondary))]') => (text ? <span className={cn(/* allow-arbitrary-spacing: the record drawing's sizes (record.js .subl, .rh-n, .ctx) */ 'text-[13px] leading-[1.4]', tone)}>{text}</span> : undefined)

/** Reached only through StudentRecordAddress; on its own it still refuses anyone but a parent with the page on. */
export default function ParentChildPage() {
  const { studentId = '' } = useParams({ strict: false }) as { studentId?: string }
  const on = useAcadFlag('acadChildPage')
  const parent = useParentChildren()

  if (!on || (!parent.isParent && !parent.isLoading)) {
    return <RequirePermission action="view" resource="staff">{null}</RequirePermission>
  }
  if (parent.isLoading) return <div className="p-5"><Skeleton className="h-64" /></div>
  if (parent.error) return <PortalAccessError error={parent.error} portal="parent" onRetry={() => void parent.refetch()} />
  const child = parent.children.find((k) => k.studentId === studentId)
  return (
    <PortalRoleProvider value="Parent">
      {child ? <ChildRecord key={child.studentId} child={child} /> : <NotTheirs />}
    </PortalRoleProvider>
  )
}

/** The trail reads "Today › {child}", then the view (the drawing's), not the address's own words. */
function useTrail(studentId: string, name: string, view?: string) {
  const { t } = useTranslation('portal')
  const today = t('familyToday.title')
  useEffect(() => {
    const say = (items: { label: string; path?: string }[]) =>
      window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: `/academics/students/${studentId}`, items } }))
    say([{ label: today, path: '/home' }, ...(view ? [{ label: name, path: `/academics/students/${studentId}` }, { label: view }] : [{ label: name }])])
    return () => {
      say([])
    }
  }, [studentId, name, view, today])
}

function NotTheirs() {
  const { t } = useTranslation('portal')
  const navigate = useNavigate()
  return (
    <div className="flex flex-col items-start gap-3 p-5">
      <h1 className="ef-display m-0 text-2xl font-bold text-[rgb(var(--text-primary))]">{t('child.gone')}</h1>
      <p className="m-0 text-[rgb(var(--text-secondary))]">{t('child.goneHint')}</p>
      <Button variant="outline" onClick={() => void navigate({ to: '/home' })}>{t('child.backToday')}</Button>
    </div>
  )
}

function ChildRecord({ child }: { child: ChildProfile }) {
  const { view } = useSearch({ strict: false }) as { view?: string }
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? child.schoolId
  const request = usePortalRequest()
  const { t } = useTranslation('portal')
  const viewTitle = view === 'notes' ? t('child.notes.title') : view === 'family' || view === 'details' || view === 'health' ? t(`child.${view}`) : undefined
  useTrail(child.studentId, fullName(child), viewTitle)
  const record = useQuery({
    queryKey: ['portal-child', schoolId, child.studentId],
    queryFn: () => apiGet<StudentResponseDto>(`/academics/students/${child.studentId}`, { schoolId }, request),
  })
  if (view === 'notes') return <ChildNotes child={child} schoolId={schoolId} />
  if (view === 'family' || view === 'details' || view === 'health') {
    return <RecordView child={child} view={view} data={record.data} failed={record.isError} retry={() => void record.refetch()} />
  }
  return <Overview child={child} schoolId={schoolId} data={record.data} failed={record.isError} retry={() => void record.refetch()} />
}

function useHomeroomTeacher(child: ChildProfile, schoolId: string) {
  const navigate = useNavigate()
  const leaveOn = useFeature('acadStudentLeave')
  const leave = useStudentLeave(schoolId, child.studentId, { role: 'Parent', canRead: leaveOn })
  const homeroom = (leave.data as { homeroomTeacherName?: string } | undefined)?.homeroomTeacherName
  const messagesOn = useFeature('acadConversations')
  const teachers = useRecipients(schoolId, { role: 'Parent', canRead: messagesOn && !!homeroom })
  const named = teachers.rows.filter((r) => r.party.kind === 'staff' && r.about?.studentId === child.studentId && r.name === homeroom)
  const teacher = named.length === 1 ? named[0] : undefined
  const write = teacher
    ? () => void navigate({ to: '/messages' as never, search: { view: 'teachers', to: teacher.party.id, about: child.studentId } as never })
    : undefined
  return { homeroom, teacher, write, leaveOn }
}

function ChildNotes({ child, schoolId }: { child: ChildProfile; schoolId: string }) {
  const { teacher, write } = useHomeroomTeacher(child, schoolId)
  return <NotesView child={child} teacher={teacher?.name} write={write} />
}

interface ReadState {
  data?: StudentResponseDto
  failed: boolean
  retry: () => void
}

function Failed({ name, retry }: { name: string; retry: () => void }) {
  const { t } = useTranslation('portal')
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-5">
      <p className="m-0 font-semibold text-[rgb(var(--text-primary))]" data-clarity-mask="true">{t('child.failed', { name })}</p>
      <Button onClick={retry}>{t('child.retry')}</Button>
    </div>
  )
}

function Overview({ child, schoolId, data, failed, retry }: ReadState & { child: ChildProfile; schoolId: string }) {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const n = (v: number) => localDigits(String(v), language)
  const navigate = useNavigate()
  const settings = useSettings()
  const { formatWhole: format } = useCurrency(settings)
  const { activeSchoolYear } = useShell()
  const today = useSchoolToday()
  const device = useConversationDevice()
  const desktop = device === 'desktop'
  const me = useAuthStore((s) => s.user?.email?.toLowerCase())

  const year = usePortalCurrentAcademicYear(schoolId)
  const yearId = activeSchoolYear?.id ?? year.data?.id ?? ''
  const periods = usePortalGradingPeriods(schoolId, yearId)
  const term = periods.data?.find((p) => p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))
  const attendance = usePortalStudentAttendance(child.studentId, schoolId, term?.startDate.slice(0, 10) ?? '', today)
  const sections = useStudentSections(child.studentId, schoolId, { academicYearId: yearId || undefined })
  const classwork = useStudentClasswork(sections.data?.map((s) => s.sectionId) ?? [], schoolId)
  const invoices = useAllStudentInvoices(schoolId, child.studentId)
  const cards = usePublishedCards(child.studentId, schoolId)
  const termStart = term?.startDate.slice(0, 10) ?? ''
  const calendar = usePortalCalendarDates(schoolId, termStart ? yearId : '', { from: termStart, to: today })

  const { homeroom, teacher, write, leaveOn } = useHomeroomTeacher(child, schoolId)
  const notes = useChildNotes(child.studentId)
  const notesLine = useNotesLine(notes)
  const noteTime = useNoteTime()

  // A read that failed is said, or its line would just be missing.
  const reads = [
    year,
    periods,
    attendance,
    sections,
    cards,
    calendar,
    { isError: classwork.isError, refetch: () => classwork.queries.filter((q) => q.isError).forEach((q) => void q.refetch()) },
    { isError: !!invoices.error, refetch: () => invoices.refetch() },
  ].filter((r) => r.isError)
  const retryAll = () => {
    if (failed) retry()
    reads.forEach((r) => void r.refetch())
  }

  const open = (invoices.data?.items ?? []).filter((inv) => OPEN.has(inv.status) && (inv.amountDue ?? 0) > 0)
  const feesKnown = !invoices.isLoading && !invoices.error && !invoices.isPartialError
  const owed = feesKnown ? open.reduce((sum, inv) => sum + (inv.amountDue ?? 0), 0) : 0
  const oldest = [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0]
  const late = feesKnown && oldest ? daysBetween(oldest.dueDate.slice(0, 10), today) : 0
  const amount = format(owed)
  // A one-line bill is named by what it is for ("January tuition"), any other by its period.
  const billName = (inv: (typeof open)[number]) =>
    (inv.lineItems?.length === 1 ? inv.lineItems[0].description : billingPeriodName(inv, language)) || t('familyToday.fees')
  const paid = oldest && (invoices.data?.items ?? [])
    .filter((inv) => inv.status === 'paid' && inv.dueDate < oldest.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .at(-1)
  const paidName = paid && billingPeriodName(paid, language)
  const paidTo = paid && paidName ? recentPeriod(paidName, paid.dueDate, today) : undefined
  const fees = () => void navigate({ to: '/parent-portal/fees' as never, search: { child: child.studentId } as never })

  useDockPlace({
    shape: 'record',
    kind: 'Student',
    state: owed > 0 ? 'owes' : undefined,
    values: { amount },
    jobs: owed > 0 ? { 'Pay {amount}': { label: t('child.pay', { amount }), icon: Wallet, onPress: fees, style: 'filled' } } : {},
    back: { label: t('familyToday.title'), href: '/home' },
  })

  const marks = attendance.data
  const absent = (marks ?? []).filter((r) => r.status === 'absent').sort((a, b) => a.date.localeCompare(b.date))
  const attendanceLine = !term || !marks
    ? undefined
    : absent.length > 0
      ? t('child.absent', { count: absent.length, n: n(absent.length), day: formatSchoolDate(absent[absent.length - 1].date.slice(0, 10), 'monthDay', { language }) })
      : marks.length > 0 ? t('child.noAbsences') : undefined

  // Part of a term would read as the whole of it, so a page cut short draws no strip.
  const calendarPage = calendar.data as { items?: { date: string; isInstructionalDay: boolean }[]; hasMore?: boolean } | undefined
  const schoolDays = calendarPage?.items && !calendarPage.hasMore
    ? calendarPage.items.filter((d) => d.isInstructionalDay).map((d) => d.date.slice(0, 10)).filter((d) => d >= termStart && d <= today).sort()
    : []
  const away = new Set(absent.map((r) => r.date.slice(0, 10)))
  const card = [...(cards.data?.items ?? [])].filter((c) => c.publishedAt).sort((a, b) => a.publishedAt!.localeCompare(b.publishedAt!)).at(-1)
  const cardTerm = periods.data?.find((p) => p.id === card?.termId)?.name

  const due = (classwork.data ?? [])
    .filter((c) => c.dueDate && c.dueDate.slice(0, 10) >= today && c.dueDate.slice(0, 10) <= addIsoDays(today, 13))
    .slice(0, 3)
  const courseOf = (sectionId: string) => sections.data?.find((s) => s.sectionId === sectionId)?.courseName

  const grade = child.gradeLevel ?? data?.currentGradeLevel
  const guardians = data?.guardians ?? []
  const mine = guardians.filter((g) => !!me && g.email?.toLowerCase() === me)
  const others = guardians.filter((g) => !mine.includes(g)).map(fullName)
  const familyLine = !data
    ? undefined
    : mine.length > 0
      ? others.length > 0 ? t('child.youAnd', { names: others.join(t('familyToday.and')) }) : t('child.you')
      : others.join(t('familyToday.and'))
  const health = [...(data?.medicalInfo?.conditions ?? []), ...(data?.medicalInfo?.allergies ?? [])].join(' · ')

  const toView = (next: 'family' | 'details' | 'health' | 'notes') => ({
    href: `/academics/students/${child.studentId}?view=${next}`,
    onPress: () => void navigate({ to: '/academics/students/$studentId' as never, params: { studentId: child.studentId } as never, search: { view: next } as never }),
  })
  const toPage = (to: string) => ({ href: `${to}?child=${child.studentId}`, onPress: () => void navigate({ to: to as never, search: { child: child.studentId } as never }) })
  const message = write && teacher && (
    <a
      href={`/messages?view=teachers&to=${encodeURIComponent(teacher.party.id)}&about=${child.studentId}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        write()
      }}
      className={cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[rgb(var(--background-secondary))] px-5 py-2.5 text-xs font-semibold leading-[1.35] text-[rgb(var(--tint-ink))] no-underline', focusRing, device === 'phone' ? 'self-stretch' : !desktop && 'mb-6')}
    >
      <MessageCircle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
      <span data-clarity-mask="true">{t('classroom.message', { name: teacher.name })}</span>
    </a>
  )
  const feesRow = { href: `/parent-portal/fees?child=${child.studentId}`, onPress: fees }

  return (
    <div data-page="family-child" className="flex flex-col gap-5 px-4 pb-4 pt-2 sm:px-6 lg:px-8 phone:pt-7">
      <header className="mb-1 flex phone:mb-3 flex-col items-center gap-2 text-center sm:flex-row sm:items-start sm:gap-4 sm:text-left">
        <Avatar name={fullName(child)} personId={child.studentId} personKind="student" size="2xl" decorative className="h-22 w-22 sm:h-18 sm:w-18" />
        <div className="flex min-w-0 flex-col items-center sm:flex-1 sm:items-start">
          <h1 className={/* allow-arbitrary-spacing: the record drawing's sizes (record.js .subl, .rh-n, .ctx) */ "ef-display m-0 self-stretch text-[30px] font-bold leading-9 tracking-[-0.02em] text-[rgb(var(--text-primary))] phone:text-[28px] phone:leading-8.5"} data-clarity-mask="true">{fullName(child)}</h1>
          <p className={cn('m-0 text-[rgb(var(--text-secondary))]', desktop ? /* allow-arbitrary-spacing: the record drawing's sizes (record.js .subl, .rh-n, .ctx) */ 'text-[13px] leading-[1.7]' : 'text-sm leading-5')} data-clarity-mask="true">
            {[grade && t('familyToday.grade', { grade: localDigits(grade, language) }), homeroom && t('child.homeroom', { name: homeroom })].filter(Boolean).join(' · ')}
          </p>
          {device !== 'phone' && message}
        </div>
        {device === 'phone' && message}
        {desktop && owed > 0 && (
          <Button onClick={fees}>
            <Wallet className="h-4.5 w-4.5" aria-hidden="true" />
            {t('child.pay', { amount })}
          </Button>
        )}
      </header>

      {(failed || reads.length > 0) && <Failed name={child.firstName} retry={retryAll} />}

      <div className="grid items-start gap-6 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          {(notes.unread.length > 0 || (late > 0 && oldest)) && (
            <GroupedList className={NOW} header={<span className="text-[rgb(var(--state-warning-fg))]">{t('child.needsAttention')}</span>}>
              {notes.unread.length > 0 && (
                <ListRow
                  title={rowTitle(<span data-clarity-mask="true">{t('child.notes.card', { count: notes.unread.length, n: n(notes.unread.length), name: child.firstName })}</span>, 'font-semibold')}
                  subtitle={rowLine(t('child.notes.sent', { when: noteTime(notes.unread.map((x) => x.toldAt).sort().reverse()[0]) }), 'text-[rgb(var(--state-warning-fg))]')}
                  {...toView('notes')}
                />
              )}
              {late > 0 && oldest && (
                <ListRow
                  title={rowTitle(t('child.lateTitle', { what: billName(oldest), count: late, n: n(late) }), 'font-semibold')}
                  subtitle={rowLine(t('child.lateLine', { amount, day: formatSchoolDate(oldest.dueDate, 'monthDay', { language }) }), 'text-[rgb(var(--state-warning-fg))]')}
                  {...feesRow}
                />
              )}
            </GroupedList>
          )}
          <GroupedList className={GROUP} header={t('child.thisTerm')}>
            <ListRow
              title={rowTitle(t('child.attendance'))}
              wrapSubtitle
              subtitle={
                attendanceLine && (
                  <>
                    {rowLine(attendanceLine)}
                    {schoolDays.length > 0 && (
                      <span aria-hidden="true" className="mt-1.5 flex h-3 max-w-65 items-end gap-0.5">
                        {schoolDays.map((day) => (
                          <i key={day} className={cn('flex-1 rounded-full', away.has(day) ? 'h-3 bg-[rgb(var(--state-danger-mark))]' : 'h-1.5 bg-separator')} />
                        ))}
                      </span>
                    )}
                  </>
                )
              }
              {...toPage('/parent-portal/attendance')}
            />
            <ListRow
              title={rowTitle(t('child.grades'))}
              subtitle={rowLine(card && cardTerm ? t('child.published', { term: cardTerm, day: formatSchoolDate(card.publishedAt!.slice(0, 10), 'monthDay', { language }) }) : term?.name)}
              {...toPage('/parent-portal/grades')}
            />
            <ListRow
              title={rowTitle(t('child.fees'))}
              subtitle={rowLine(!feesKnown ? undefined : owed > 0 ? [t('child.owing', { amount }), paidTo && t('child.paidThrough', { period: paidTo })].filter(Boolean).join(' · ') : t('familyToday.paidUp'))}
              {...feesRow}
            />
            {leaveOn && (
              <ListRow
                title={rowTitle(t('child.leave'))}
                subtitle={rowLine(t('child.leaveLine'))}
                href={`/home?leave=${child.studentId}`}
                onPress={() => void navigate({ to: '/home' as never, search: { leave: child.studentId } as never })}
              />
            )}
          </GroupedList>
          {due.length > 0 && (
            <GroupedList className={GROUP} header={t('familyToday.comingUp')}>
              {due.map((c) => (
                <ListRow
                  key={c.id}
                  title={rowTitle(c.title)}
                  subtitle={rowLine(c.description || courseOf(c.sectionId))}
                  value={rowLine(shortDayOf(c.dueDate!.slice(0, 10), language))}
                  href={`/academics/classrooms/${c.sectionId}`}
                  onPress={() => void navigate({ to: '/academics/classrooms/$sectionId' as never, params: { sectionId: c.sectionId } as never })}
                />
              ))}
            </GroupedList>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {(data || !notes.off) && (
            <GroupedList className={GROUP} header={t(health ? 'child.familyAndHealth' : 'child.family')}>
              {data && <ListRow title={rowTitle(t('child.family'))} subtitle={familyLine && rowLine(<span data-clarity-mask="true">{familyLine}</span>)} {...toView('family')} />}
              {health && <ListRow title={rowTitle(t('child.health'))} subtitle={rowLine(<span data-clarity-mask="true">{health}</span>)} {...toView('health')} />}
              {!notes.off && <ListRow title={rowTitle(t('child.notes.title'))} subtitle={rowLine(notesLine)} {...toView('notes')} />}
            </GroupedList>
          )}
          {data && (
            <GroupedList className={GROUP} header={t('child.record')}>
              <ListRow
                title={rowTitle(t('child.details'), 'font-normal')}
                subtitle={data.studentNumber && rowLine(<span data-clarity-mask="true">{t('child.studentId', { id: data.studentNumber })}</span>)}
                {...toView('details')}
              />
            </GroupedList>
          )}
          {!data && !failed && <Skeleton className="h-40" />}
        </div>
      </div>
    </div>
  )
}

function RecordView({ child, view, data, failed, retry }: ReadState & { child: ChildProfile; view: 'family' | 'details' | 'health' }) {
  const { t } = useTranslation('portal')
  const back = { label: fullName(child), href: `/academics/students/${child.studentId}` as const }
  useDockPlace({ shape: 'record', kind: 'Student', back })

  return (
    <div data-page={`family-child-${view}`} className="flex flex-col gap-5 px-4 pb-4 pt-2 sm:px-6 lg:px-8">
      <header>
        <h1 className="ef-display m-0 text-3xl font-[650] leading-9 text-[rgb(var(--text-primary))] touch:text-2xl touch:leading-7.5 phone:text-3xl phone:leading-9">{t(`child.${view}`)}</h1>
        <PageSchoolLine className="phone:mt-4" />
      </header>
      {failed && <Failed name={child.firstName} retry={retry} />}
      {!data && !failed && <Skeleton className="h-40" />}
      {data && view === 'family' && <FamilyView data={data} />}
      {data && view === 'health' && <HealthView data={data} />}
      {data && view === 'details' && <DetailsView child={child} data={data} />}
    </div>
  )
}

const masked = (text: ReactNode) => <span data-clarity-mask="true">{text}</span>
const fact = (label: string, value: ReactNode) => <ListRow key={label} wrapSubtitle title={rowTitle(label)} subtitle={rowLine(masked(value))} />
const COLUMNS = 'grid items-start gap-6 sm:grid-cols-2'

function FamilyView({ data }: { data: StudentResponseDto }) {
  const { t } = useTranslation('portal')
  const address = data.contactInfo?.address
  const home = address ? [address.street1, address.city].filter(Boolean).join(', ') : ''
  return (
    <div className={COLUMNS}>
      <GroupedList className={GROUP} header={t('child.parents')}>
        {(data.guardians ?? []).map((g) => (
          <ListRow
            key={g.guardianId}
            initials={fullName(g)}
            title={rowTitle(masked(fullName(g)))}
            subtitle={rowLine(masked([t(`child.relation.${g.relationship}`, { defaultValue: g.relationship }), g.phone].filter(Boolean).join(' · ')))}
          />
        ))}
      </GroupedList>
      {home && (
        <GroupedList className={GROUP} header={t('child.home')}>
          <ListRow title={rowTitle(masked(home))} />
        </GroupedList>
      )}
    </div>
  )
}

function HealthView({ data }: { data: StudentResponseDto }) {
  const { t } = useTranslation('portal')
  // Left out of this copy is not the same as nothing on record.
  if ((data as { withheldFields?: string[] }).withheldFields?.includes('medicalInfo')) return null
  const conditions = data.medicalInfo?.conditions ?? []
  const allergies = data.medicalInfo?.allergies ?? []
  const notes = data.medicalInfo?.notes
  return (
    <GroupedList className={GROUP} footer={t('child.healthReaders')}>
      {conditions.length > 0 && <ListRow wrapSubtitle title={rowTitle(masked(conditions.join(', ')))} subtitle={notes && rowLine(masked(notes))} />}
      {conditions.length === 0 && notes && fact(t('child.healthNotes'), notes)}
      {fact(t('child.allergies'), allergies.join(', ') || t('child.noneOnRecord'))}
    </GroupedList>
  )
}

function DetailsView({ child, data }: { child: ChildProfile; data: StudentResponseDto }) {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? child.schoolId
  const request = usePortalRequest()
  const school = useShell().activeSchool?.name
  const { homeroom } = useHomeroomTeacher(child, schoolId)
  const profile = useQuery({
    queryKey: ['portal-child-profile', schoolId, child.studentId],
    queryFn: () => apiGet<StudentProfileResponseDto>(`/academics/students/${child.studentId}/profile`, { schoolId }, request),
  })
  const long = (day: string) => formatSchoolDate(day.slice(0, 10), 'long', { language })
  const sex = data.gender && data.gender !== 'prefer_not_to_say' ? t(`child.sexes.${data.gender}`) : undefined
  const residency = data.residency ? t(`child.residency.${data.residency}`) : undefined
  const grade = data.currentGradeLevel && localDigits(data.currentGradeLevel, language)
  const entered = profile.data?.currentEnrollment?.enrollmentDate
  return (
    <>
      {profile.isError && <Failed name={child.firstName} retry={() => void profile.refetch()} />}
      <div className={COLUMNS}>
        <GroupedList className={cn(GROUP, 'sm:col-start-1 sm:row-start-1')} header={t('child.profile')}>
          {fact(t('child.name'), fullName(data))}
          {data.dateOfBirth && fact(t('child.born'), long(data.dateOfBirth))}
          {sex && fact(t('child.sex'), sex)}
          {data.studentNumber && fact(t('child.studentIdLabel'), data.studentNumber)}
        </GroupedList>
        <GroupedList className={cn(GROUP, 'sm:col-start-2 sm:row-span-2 sm:row-start-1')} header={t('child.enrollment')}>
          {school && fact(t('child.school'), [school, residency].filter(Boolean).join(' · '))}
          {grade && fact(t('child.gradeLabel'), [grade, homeroom && t('child.homeroom', { name: homeroom })].filter(Boolean).join(' · '))}
          {entered && fact(t('child.thisYear'), t('child.enteredOn', { day: long(entered) }))}
        </GroupedList>
        {data.homeLanguage && (
          <GroupedList className={cn(GROUP, 'sm:col-start-1 sm:row-start-2')} header={t('child.demographics')}>
            {fact(t('child.homeLanguage'), data.homeLanguage)}
          </GroupedList>
        )}
      </div>
    </>
  )
}
