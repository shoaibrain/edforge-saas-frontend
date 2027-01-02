/**
 * A parent's page for one of their children (route /academics/students/$studentId,
 * approved screen academics/students/record.html, persona parent). Behind `acadChildPage`.
 *
 * Every read is held until the child is one the server lists as this parent's own.
 * Only what the drawing names is put on screen, and a row with no family read behind it is left out.
 */
import { useEffect } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useAcadFlag } from '@edforge/abac'
import { useRecipients, useStudentLeave } from '@edforge/api-client/hooks'
import { useFeature } from '@edforge/api-client/features'
import { useDockPlace } from '@edforge/config/dock-place'
import { addIsoDays, billingPeriodName, formatSchoolDate, localDigits, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import { Avatar, Button, GroupedList, ListRow, Skeleton, useConversationDevice } from '@edforge/ui'
import { MessageCircle } from 'lucide-react'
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
import { useParentChildren, type ChildProfile } from '../../hooks/useParentChildren'
import { RequirePermission } from '../../components/secure/RequirePermission'
import { PortalRoleProvider } from '../../lib/portal-role'
import { PortalAccessError } from '../portal-shared/PortalAccessError'
import { useChildNotes } from '../../hooks/useChildNotes'
import { NotesView, useNoteTime, useNotesLine } from './child-notes'

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`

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

/** The trail reads "Today › {child}" (the drawing's), not the address's own words. */
function useTrail(studentId: string, name: string) {
  const { t } = useTranslation('portal')
  const today = t('familyToday.title')
  useEffect(() => {
    const say = (items: { label: string; path?: string }[]) =>
      window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: `/academics/students/${studentId}`, items } }))
    say([{ label: today, path: '/home' }, { label: name }])
    return () => {
      say([])
    }
  }, [studentId, name, today])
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
  useTrail(child.studentId, fullName(child))
  const record = useQuery({
    queryKey: ['portal-child', schoolId, child.studentId],
    queryFn: () => apiGet<StudentResponseDto>(`/academics/students/${child.studentId}`, { schoolId }, request),
  })
  if (view === 'notes') return <ChildNotes child={child} schoolId={schoolId} />
  if (view === 'family' || view === 'details') {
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
  const desktop = useConversationDevice() === 'desktop'
  const me = useAuthStore((s) => s.user?.email?.toLowerCase())

  const year = usePortalCurrentAcademicYear(schoolId)
  const yearId = activeSchoolYear?.id ?? year.data?.id ?? ''
  const periods = usePortalGradingPeriods(schoolId, yearId)
  const term = periods.data?.find((p) => p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))
  const attendance = usePortalStudentAttendance(child.studentId, schoolId, term?.startDate.slice(0, 10) ?? '', today)
  const sections = useStudentSections(child.studentId, schoolId, { academicYearId: yearId || undefined })
  const classwork = useStudentClasswork(sections.data?.map((s) => s.sectionId) ?? [], schoolId)
  const invoices = useAllStudentInvoices(schoolId, child.studentId)

  const { homeroom, teacher, write, leaveOn } = useHomeroomTeacher(child, schoolId)
  const notes = useChildNotes(child.studentId)
  const notesLine = useNotesLine(notes)
  const noteTime = useNoteTime()

  // A read that failed is said, or its line would just be missing.
  const reads = [year, periods, attendance, sections].filter((r) => r.isError)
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
  const fees = () => void navigate({ to: '/parent-portal/fees' as never, search: { child: child.studentId } as never })

  useDockPlace({
    shape: 'record',
    kind: 'Student',
    state: owed > 0 ? 'owes' : undefined,
    values: { amount },
    jobs: owed > 0 ? { 'Pay {amount}': { label: t('child.pay', { amount }), onPress: fees, style: 'filled' } } : {},
    back: { label: t('familyToday.title'), href: '/home' },
  })

  const marks = attendance.data
  const absent = (marks ?? []).filter((r) => r.status === 'absent').sort((a, b) => a.date.localeCompare(b.date))
  const attendanceLine = !term || !marks
    ? undefined
    : absent.length > 0
      ? t('child.absent', { count: absent.length, n: n(absent.length), day: formatSchoolDate(absent[absent.length - 1].date.slice(0, 10), 'monthDay', { language }) })
      : marks.length > 0 ? t('child.noAbsences') : undefined

  const due = (classwork.data ?? [])
    .filter((c) => c.dueDate && c.dueDate.slice(0, 10) >= today && c.dueDate.slice(0, 10) <= addIsoDays(today, 13))
    .slice(0, 3)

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

  const toView = (next: 'family' | 'details' | 'notes') => () =>
    void navigate({ to: '/academics/students/$studentId' as never, params: { studentId: child.studentId } as never, search: { view: next } as never })
  const toPage = (to: string) => () => void navigate({ to: to as never, search: { child: child.studentId } as never })

  return (
    <div data-page="family-child" className="flex flex-col gap-5 px-4 pb-4 pt-2 lg:px-5">
      <header className="flex flex-col items-center gap-3 text-center lg:flex-row lg:items-start lg:text-left">
        <Avatar name={fullName(child)} personId={child.studentId} personKind="student" size="2xl" decorative />
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1 self-stretch lg:items-start">
          <h1 className="ef-display m-0 text-3xl font-bold leading-9 text-[rgb(var(--text-primary))]" data-clarity-mask="true">{fullName(child)}</h1>
          <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]" data-clarity-mask="true">
            {[grade && t('familyToday.grade', { grade: localDigits(grade, language) }), homeroom && t('child.homeroom', { name: homeroom })].filter(Boolean).join(' · ')}
          </p>
          {write && teacher && (
            <Button variant="outline" className="mt-2 h-auto min-h-11 self-stretch whitespace-normal py-2 phone:h-auto touch:h-auto lg:self-start" onClick={write}>
              <MessageCircle className="h-4.5 w-4.5" aria-hidden="true" />
              <span data-clarity-mask="true">{t('classroom.message', { name: teacher.name })}</span>
            </Button>
          )}
        </div>
        {desktop && owed > 0 && <Button onClick={fees}>{t('child.pay', { amount })}</Button>}
      </header>

      {(failed || reads.length > 0) && <Failed name={child.firstName} retry={retryAll} />}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          {(notes.unread.length > 0 || (late > 0 && oldest)) && (
            <GroupedList header={<span className="text-[rgb(var(--state-warning-fg))]">{t('child.needsAttention')}</span>}>
              {notes.unread.length > 0 && (
                <ListRow
                  className="bg-[rgb(var(--state-warning-bg))]"
                  title={<span data-clarity-mask="true">{t('child.notes.card', { count: notes.unread.length, n: n(notes.unread.length), name: child.firstName })}</span>}
                  subtitle={t('child.notes.sent', { when: noteTime(notes.unread.map((x) => x.toldAt).sort().reverse()[0]) })}
                  onPress={toView('notes')}
                />
              )}
              {late > 0 && oldest && (
                <ListRow
                  className="bg-[rgb(var(--state-warning-bg))]"
                  title={t('child.lateTitle', { what: billingPeriodName(oldest, language) || t('familyToday.fees'), count: late, n: n(late) })}
                  subtitle={t('child.lateLine', { amount, day: formatSchoolDate(oldest.dueDate, 'monthDay', { language }) })}
                  onPress={fees}
                />
              )}
            </GroupedList>
          )}
          <GroupedList header={t('child.thisTerm')}>
            <ListRow title={t('child.attendance')} subtitle={attendanceLine} onPress={toPage('/parent-portal/attendance')} />
            <ListRow title={t('child.grades')} subtitle={term?.name} onPress={toPage('/parent-portal/grades')} />
            <ListRow
              title={t('child.fees')}
              subtitle={!feesKnown ? undefined : owed > 0 ? t('child.owing', { amount }) : t('familyToday.paidUp')}
              onPress={fees}
            />
            {leaveOn && (
              <ListRow
                title={t('child.leave')}
                subtitle={t('child.leaveLine')}
                onPress={() => void navigate({ to: '/home' as never, search: { leave: child.studentId } as never })}
              />
            )}
          </GroupedList>
          {due.length > 0 && (
            <GroupedList header={t('familyToday.comingUp')}>
              {due.map((c) => (
                <ListRow key={c.id} title={c.title} value={formatSchoolDate(c.dueDate!.slice(0, 10), 'monthDay', { language })} />
              ))}
            </GroupedList>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {(data || !notes.off) && (
            <GroupedList header={t(health ? 'child.familyAndHealth' : 'child.family')}>
              {data && <ListRow title={t('child.family')} subtitle={familyLine && <span data-clarity-mask="true">{familyLine}</span>} onPress={toView('family')} />}
              {health && <ListRow title={t('child.health')} subtitle={<span data-clarity-mask="true">{health}</span>} />}
              {!notes.off && <ListRow title={t('child.notes.title')} subtitle={notesLine} onPress={toView('notes')} />}
            </GroupedList>
          )}
          {data && (
            <GroupedList header={t('child.record')}>
              <ListRow
                title={t('child.details')}
                subtitle={data.studentNumber && <span data-clarity-mask="true">{t('child.studentId', { id: data.studentNumber })}</span>}
                onPress={toView('details')}
              />
            </GroupedList>
          )}
          {!data && !failed && <Skeleton className="h-40" />}
        </div>
      </div>
    </div>
  )
}

function RecordView({ child, view, data, failed, retry }: ReadState & { child: ChildProfile; view: 'family' | 'details' }) {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const masked = (text: string) => <span data-clarity-mask="true">{text}</span>
  const back = { label: child.firstName, href: `/academics/students/${child.studentId}` as const }
  useDockPlace({ shape: 'record', kind: 'Student', back })
  const address = data?.contactInfo?.address
  const home = address ? [address.street1, address.city].filter(Boolean).join(', ') : ''
  const facts: [string, string | undefined][] = data
    ? [
        [t('child.name'), fullName(data)],
        [t('child.born'), data.dateOfBirth && formatSchoolDate(data.dateOfBirth.slice(0, 10), 'long', { language })],
        [t('child.studentIdLabel'), data.studentNumber],
        [t('child.gradeLabel'), data.currentGradeLevel && localDigits(data.currentGradeLevel, language)],
        [t('child.entered'), data.enrollmentDate && formatSchoolDate(data.enrollmentDate.slice(0, 10), 'long', { language })],
      ]
    : []

  return (
    <div data-page={`family-child-${view}`} className="flex flex-col gap-5 px-4 pb-4 pt-2 lg:px-5">
      <h1 className="ef-display m-0 text-3xl font-bold leading-9 text-[rgb(var(--text-primary))]">{t(view === 'family' ? 'child.family' : 'child.details')}</h1>
      {failed && <Failed name={child.firstName} retry={retry} />}
      {!data && !failed && <Skeleton className="h-40" />}
      {data && view === 'family' && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <GroupedList header={t('child.parents')}>
            {(data.guardians ?? []).map((g) => (
              <ListRow
                key={g.guardianId}
                initials={fullName(g)}
                title={masked(fullName(g))}
                subtitle={masked([t(`child.relation.${g.relationship}`, { defaultValue: g.relationship }), g.phone].filter(Boolean).join(' · '))}
              />
            ))}
          </GroupedList>
          {home && (
            <GroupedList header={t('child.home')}>
              <ListRow title={masked(home)} />
            </GroupedList>
          )}
        </div>
      )}
      {data && view === 'details' && (
        <GroupedList header={t('child.profile')}>
          {facts.filter(([, value]) => !!value).map(([label, value]) => (
            <ListRow key={label} title={label} value={masked(value!)} />
          ))}
        </GroupedList>
      )}
    </div>
  )
}
