/**
 * People › Add staff (/people/staff/new) and Edit staff
 * (/people/staff/$staffId/edit): one task page, not a wizard, as on the
 * approved canvas. A tinted head with the school and Cancel; Who → Job →
 * Contact (→ Government register, PABSON) → Login under numbered rule
 * headings; the staff card and "Ready on day one" on the right; a dock that
 * sums up the person and saves.
 *
 * Create: the staff ID is made from the initials when the page opens and
 * checked on the server. A same-name match (people who left included) offers
 * Rehire instead. The sign-in role follows the job on the server. A login is
 * sent now or not at all; when the email already signs in to the workspace
 * and backs no staff record, that login is offered for linking instead, so
 * no second login is made and no invite goes out.
 *
 * Edit: the form is read from the record (`formFromStaff`) and only what
 * changed is sent (`toUpdateStaff`). The staff ID is shown, never changed.
 * The start date can be corrected until the person first leaves or is
 * rehired (`canEditHireDate`); after that it is shown only, since a rehire is
 * a status change. The job belongs to a
 * school assignment (Work tab), the employment status to its own change flow,
 * and the login to the Access tab, so none of them is edited here; the email
 * is read-only once there is a login.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, Check, FlaskConical, Globe, Monitor, Plus, Shapes, Sigma, User, UserPen, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useConfirm } from '../people-ui/confirm'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { readApiError } from '@edforge/api-client/errors'
import { isPlaceholderEmail, shownEmail } from '@edforge/types'
import { InlineAlert, StickySaveBar, cn, isVersionConflict, onVersionConflict, useTaskFrame } from '@edforge/ui'
import { Field, Input, Select, Switch } from '@edforge/ui/forms'
import { NEPAL_PROVINCES, type StaffResponseDto, type UserResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../stores/app.store'
import { staffService } from '../../services/staff.service'
import { parseApiError } from '../../services/people.service'
import { invalidatePeople, staffKeys, useStaffEmploymentHistory } from '../../hooks/useStaff'
import { useDepartments } from '../../hooks/useDepartments'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { useSchools } from '../../hooks/useSchools'
import { useStaffRights } from '../../hooks/useStaffRights'
import { canEditHireDate, canGiveLogin, statusLabel } from '../../lib/staff-lifecycle'
import {
  APPOINTMENT_TYPES,
  MARITAL_STATUSES,
  NATIONALITIES,
  addStaffErrors,
  buildRoster,
  emptyAddStaffForm,
  formFromStaff,
  isNepalMobile,
  jobKey,
  pronounsOf,
  sameName,
  staffCode,
  staffIdFor,
  suggestedSignInRole,
  teaches,
  titleOf,
  toCreateStaff,
  toUpdateStaff,
  type AddStaffField,
  type AddStaffForm,
  type EmploymentType,
  type Gender,
  type ProfileTab,
} from '../../lib/people'
import { JobPicker } from './JobPicker'
import { ChoiceChip, Segmented } from '../people-ui/choices'
import { SchoolDateField } from '../people-ui/SchoolDateField'
import { Chip } from '../people-ui/parts'
import { SOFT, tonal } from '../people-ui/tones'
import { EmploymentStatusDialog, GiveLoginDialog, resendFailed } from '../staff'

const GENDERS: Gender[] = ['female', 'male', 'non_binary', 'prefer_not_to_say']
/** CAL-10: a staff date of birth opens about this many years back, not on this month. */
const STAFF_DOB_YEARS_BACK = 30
const WORKS: EmploymentType[] = ['full_time', 'part_time', 'contract', 'temporary', 'volunteer']
const SUBJECT_ICON: Record<string, ReactNode> = {
  prePrimary: <Shapes />,
  english: <b className="text-xs font-bold">Aa</b>,
  nepali: <b className="text-xs font-bold">क</b>,
  maths: <Sigma />,
  science: <FlaskConical />,
  social: <Globe />,
  computer: <Monitor />,
}
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const LINK = cn('font-semibold underline', FOCUS)

function RuleHead({ n, done, title, hint, id }: { n: number; done: boolean; title: string; hint?: string; id: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold', done ? SOFT.success : 'bg-[rgb(var(--tint-ink))] text-[rgb(var(--background-secondary))]')} aria-hidden="true">
        {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
      </span>
      <h2 id={id} className="text-lg font-bold text-[rgb(var(--text-primary))]">{title}</h2>
      {hint && <span className="text-sm text-[rgb(var(--text-secondary))]">{hint}</span>}
      <span className="h-px min-w-6 flex-1 bg-[rgb(var(--border-primary)/0.4)]" aria-hidden="true" />
    </div>
  )
}

const Label = ({ id, children, optional }: { id?: string; children: ReactNode; optional?: string }) => (
  <span id={id} className="text-sm font-medium text-[rgb(var(--text-primary))]">{children}{optional && <span className="font-normal text-[rgb(var(--text-tertiary))]"> {optional}</span>}</span>
)

/** A one-line note in a form section, with the place the thing is changed instead. */
const Note = ({ children }: { children: ReactNode }) => (
  <p className={cn('flex flex-wrap items-center gap-x-1.5 rounded-xl px-3.5 py-2.5 text-sm leading-5', SOFT.neutral)}>{children}</p>
)

export type StaffFormProps =
  | { mode: 'create'; staff?: undefined; from?: undefined }
  /** `from` is the profile tab Edit was opened from; Save and Cancel go back to it. */
  | { mode: 'edit'; staff: StaffResponseDto; from?: ProfileTab }

export function StaffFormPage({ mode, staff, from }: StaffFormProps) {
  const editing = mode === 'edit'
  const { t, i18n } = useTranslation('people')
  const { ask, sheet: confirmSheet } = useConfirm()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const activeSchoolId = useActiveSchoolId()
  const schoolId = editing ? staff.primarySchoolId : activeSchoolId
  // Add needs create:staff and Edit needs edit:staff at the school (Principal or a TenantAdmin).
  const rights = useStaffRights(schoolId)
  const allowed = editing ? rights.canEditStaff : rights.canAddStaff
  const archetype = useTenantContext().archetype ?? null
  const isPabson = archetype === 'PABSON'
  const { today, format } = useSchoolDate()
  const { schoolMap } = useSchools()
  // Add staff shows the staff alone (the count, a same-name match); Edit also shows their classrooms.
  const roster = usePeopleRoster(activeSchoolId, { classrooms: editing })
  const { data: departments = [] } = useDepartments(schoolId ?? undefined)
  const { data: history } = useStaffEmploymentHistory(editing ? staff.staffId : undefined)
  const hireDateEditable = editing && canEditHireDate(staff, history)
  const schoolName = schoolId ? schoolMap.get(schoolId) : undefined
  const n = (v: number) => localDigits(v, i18n.language)
  const subjectKeys = isPabson ? ['prePrimary', 'english', 'nepali', 'maths', 'science', 'social', 'computer'] : ['english', 'maths', 'science', 'social', 'computer']
  const subjects = subjectKeys.map((k) => ({ key: k, label: t(`addStaff.subjects.${k}`) }))
  const [digits, setDigits] = useState(() => String(Math.floor(1000 + Math.random() * 9000)))
  /** The form as the record was read (edit) — what Save compares against. */
  const [before] = useState<AddStaffForm>(() => (editing ? formFromStaff(staff, { isPabson, subjects: subjects.map((s) => s.label) }) : emptyAddStaffForm(today)))
  const [form, setForm] = useState<AddStaffForm>(before)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [another, setAnother] = useState(false)
  const [newSubject, setNewSubject] = useState<string | null>(null)
  const [emailTaken, setEmailTaken] = useState<StaffResponseDto | null>(null)
  /** The workspace login that already signs in with the email typed and backs no staff record. */
  const [foundLogin, setFoundLogin] = useState<UserResponseDto | null>(null)
  const [linkLogin, setLinkLogin] = useState(true)
  /** One lookup per email typed, so Save can wait for the one the blur started. */
  const lookup = useRef<{ email: string; found: Promise<{ staff: StaffResponseDto | null; login: UserResponseDto | null }> } | null>(null)
  const [notThem, setNotThem] = useState<string | null>(null)
  const [rehire, setRehire] = useState<StaffResponseDto | null>(null)
  const [statusOpen, setStatusOpen] = useState(false)
  const [giveLoginOpen, setGiveLoginOpen] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [lockedFields, setLockedFields] = useState<string[]>([])

  const savedName = editing ? [staff.firstName, staff.lastSurname].filter(Boolean).join(' ') : ''
  const pageTitle = editing ? t('addStaff.edit.title', { name: savedName }) : t('addStaff.title')
  // The trail reads People › Staff › <name> › Edit ("edit" has its own nav label).
  const crumbSegment = editing ? staff.staffId : 'new'
  const crumbLabel = editing ? savedName : pageTitle
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: crumbSegment, label: crumbLabel } }))
  }, [crumbSegment, crumbLabel])
  const errors = useMemo(() => {
    const e = addStaffErrors(form, { isPabson })
    // A locked start date isn't edited here, so a record without one can't be stopped by it.
    if (editing && !hireDateEditable) delete e.hireDate
    return e
  }, [form, isPabson, editing, hireDateEditable])
  const patch = useMemo(() => (editing ? toUpdateStaff(before, form, { isPabson, hireDateEditable }) : {}), [editing, before, form, isPabson, hireDateEditable])
  // Add: anything typed counts; Edit: what Save would send.
  const dirty = editing ? Object.keys(patch).length > 0 : JSON.stringify(form) !== JSON.stringify(before)

  // The app's unsaved-changes pattern: the browser warns on reload or close; Cancel asks first.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // A refusal shows at the top while Save sits in the dock below: bring it into view.
  const hasRefusal = !!serverError || lockedFields.length > 0
  useEffect(() => {
    if (hasRefusal) document.getElementById('add-error')?.scrollIntoView?.({ block: 'center' })
  }, [hasRefusal, serverError, lockedFields])

  const show = (field: AddStaffField) => (tried && errors[field] ? t(`addStaff.error.${errors[field]}`) : undefined)
  const set = (patch: Partial<AddStaffForm>) => setForm((prev) => ({ ...prev, ...patch }))
  const pron = pronounsOf(form.gender)
  const name = [form.firstName.trim(), form.middleName.trim(), form.lastSurname.trim()].filter(Boolean).join(' ')
  const staffId = editing ? staffCode(staff) ?? '' : staffIdFor(form.firstName, form.lastSurname, digits)
  const signIn = form.job ? suggestedSignInRole(form.job) : undefined
  const linking = !editing && !!foundLogin && linkLogin
  // A placeholder address can never receive the invite, so the login waits for a real one.
  const placeholderEmail = isPlaceholderEmail(form.email)
  const sending = !editing && !foundLogin && form.sendLogin && !placeholderEmail
  const loginName = foundLogin ? [foundLogin.firstName, foundLogin.lastName].filter(Boolean).join(' ') || foundLogin.email : ''
  const isTeacher = !!form.job && teaches(form.job)
  const jobName = form.job ? t(jobKey(form.job), { defaultValue: form.job }) : ''
  const startsOn = form.hireDate ? format(form.hireDate, 'medium') : ''
  const inDays = form.hireDate ? Math.round((Date.parse(form.hireDate) - Date.parse(today)) / 86_400_000) : 0

  // Edit: the person as the profile reads them (login, classrooms), from the same roster.
  const row = editing
    ? roster.rows.find((r) => r.id === staff.staffId) ?? buildRoster({ staff: [staff], schoolId: staff.primarySchoolId, leaves: [], today })[0]
    : undefined
  // A login the roster couldn't resolve counts as one when a user is linked.
  const login = !row ? 'none' : row.login === 'unknown' ? (staff?.userId ? 'active' : 'none') : row.login
  const emailLocked = editing && login !== 'none'

  const match = editing ? undefined : roster.rows.find((r) => sameName(form, r.staff) && r.id !== notThem)
  const phoneOk = !!form.phone.trim() && (isPabson ? isNepalMobile(form.phone) : !errors.phone)
  const missing = [!phoneOk && 'mobile', !form.birthDate && 'dob'].filter(Boolean) as Array<'mobile' | 'dob'>
  const missingText = missing.length === 2 ? t('addStaff.rail.whatBoth') : missing[0] === 'mobile' ? t('addStaff.rail.whatMobile') : t('addStaff.rail.whatDob')

  /** Back to the profile, on the tab Edit was opened from. */
  const backToProfile = () => {
    if (editing) void navigate({ to: '/staff/$staffId', params: { staffId: staff.staffId }, search: from && from !== 'overview' ? { tab: from } : {} })
  }
  /** Leave the page; asks first when there are unsaved changes. */
  const leave = (go: () => void) => async () => {
    if (dirty && !(await ask({ title: t('common.phone.discardTitle'), body: t('common.phone.discardBody'), confirmLabel: t('common.phone.discard'), cancelLabel: t('common.phone.keepEditing'), tone: 'danger' }))) return
    go()
  }
  const toTab = (tab: ProfileTab) => leave(() => editing && void navigate({ to: '/staff/$staffId', params: { staffId: staff.staffId }, search: { tab } }))
  const cancel = editing ? leave(backToProfile) : leave(() => void navigate({ to: '/staff' }))

  const lookUp = (email: string) => {
    if (lookup.current?.email !== email) {
      const holder = staffService.getStaffByEmail(email).then((s) => (s && (!editing || s.staffId !== staff.staffId) ? s : null), () => null)
      const user = editing ? Promise.resolve(undefined) : staffService.findLoginByEmail(email).catch(() => undefined)
      lookup.current = { email, found: Promise.all([holder, user]).then(([s, u]) => ({ staff: s, login: !s && u && !u.staffId ? u : null })) }
    }
    return lookup.current.found
  }

  /** Who already holds the email: a staff record (a warning), or a login nobody is linked to yet (an offer). */
  const checkEmail = async () => {
    const email = form.email.trim().toLowerCase()
    if (!email || errors.email || (editing && email === before.email.trim().toLowerCase())) {
      setEmailTaken(null)
      setFoundLogin(null)
      return null
    }
    const found = await lookUp(email)
    if (lookup.current?.email !== email) return null
    setEmailTaken(found.staff)
    setFoundLogin(found.login)
    return found
  }

  const sendAgain = async () => {
    if (!staff?.userId) return
    try {
      await staffService.sendInvitation(staff.userId)
      toast.success(t('staffLook.sent', { name: savedName }))
      invalidatePeople(qc)
    } catch (err) {
      resendFailed(err, { t, queryClient: qc, openAccess: editing ? toTab('access') : undefined })
    }
  }

  const failed = (err: unknown) => {
    if (editing && isVersionConflict(err)) {
      void onVersionConflict(qc, [staffKeys.detail(staff.staffId), staffKeys.lists()], t('common:conflict.reloaded'))
      backToProfile()
      return
    }
    const { code, payload } = readApiError(err)
    if (code === 'USER_ALREADY_LINKED' || code === 'USER_NOT_FOUND') {
      lookup.current = null
      setFoundLogin(null)
      setServerError(t('addStaff.link.gone'))
      return
    }
    if (code === 'EMAIL_NOT_DELIVERABLE') {
      setServerError(t('refusal.notDeliverable', { name: form.firstName.trim() || savedName }))
      return
    }
    if (code === 'STAFF_FIELD_NOT_EDITABLE') {
      const fields = Array.isArray(payload.fields) ? payload.fields : []
      setLockedFields(fields.map((f) => (f && typeof f === 'object' ? String((f as { field?: unknown }).field ?? '') : '')).filter(Boolean))
      return
    }
    setServerError(parseApiError(err).message)
  }

  const submit = async () => {
    setTried(true)
    setServerError(null)
    setLockedFields([])
    if (!schoolId || Object.keys(errors).length > 0) {
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    if (editing && !dirty) return backToProfile()
    setSaving(true)
    try {
      if (editing) {
        await staffService.updateStaff(staff.staffId, patch)
        invalidatePeople(qc)
        toast.success(t('addStaff.edit.saved'))
        backToProfile()
        return
      }
      // Save can be pressed before the blur's lookup answers. An offer that only now shows (or goes) is read first.
      const offer = (await checkEmail())?.login ?? null
      if (offer?.userId !== foundLogin?.userId) {
        window.setTimeout(() => document.getElementById('add-login')?.scrollIntoView?.({ block: 'center' }), 0)
        return
      }
      const dto = toCreateStaff({ ...form, sendLogin: sending, staffUniqueId: staffId }, schoolId, { isPabson })
      const created = sending
        ? await staffService.createStaffWithUser(dto as never)
        : await staffService.createStaff((linking && offer ? { ...dto, userId: offer.userId } : dto) as never)
      const newId = (created as { staff?: { staffId: string }; staffId?: string }).staff?.staffId ?? (created as { staffId: string }).staffId
      invalidatePeople(qc)
      if (linking && offer?.accountStatus === 'disabled') toast.warning(t('addStaff.done.linked', { name }), { description: t('giveLogin.done.linkedDisabled') })
      else toast.success(linking ? t('addStaff.done.linked', { name }) : sending ? t('addStaff.done.withLogin', { name, email: form.email.trim() }) : t('addStaff.done.plain', { name }))
      if (another) {
        setFoundLogin(null)
        setLinkLogin(true)
        setForm(emptyAddStaffForm(today))
        setDigits(String(Math.floor(1000 + Math.random() * 9000)))
        setTried(false)
        // The page scrolls inside the shell's main, not the window: back to the top, typing the next first name.
        window.setTimeout(() => {
          document.getElementById('main-content')?.scrollTo?.({ top: 0 })
          document.getElementById('add-first')?.focus({ preventScroll: true })
        }, 0)
      } else {
        void navigate({ to: '/staff/$staffId', params: { staffId: newId }, search: form.classroomsNow && isTeacher ? { tab: 'work' } : {} })
      }
    } catch (err) {
      failed(err)
    } finally {
      setSaving(false)
    }
  }

  // The shell's task bar carries the title and Cancel on a phone and a tablet in the hand (FS-8): one Cancel per screen.
  const shellCancel = useTaskFrame({ title: pageTitle, onCancel: cancel })

  if (!allowed) {
    return (
      <div className="p-6">
        <InlineAlert variant="info">{editing ? t('addStaff.edit.adminOnly') : t('addStaff.adminOnly')}</InlineAlert>
      </div>
    )
  }

  const custom = form.subjects.filter((s) => !subjects.some((x) => x.label === s))
  const toggleSubject = (label: string) => set({ subjects: form.subjects.includes(label) ? form.subjects.filter((s) => s !== label) : [...form.subjects, label] })
  const loginText = t(`addStaff.edit.login.${login}`)
  const rooms = row?.teaching.classrooms.length ?? 0

  const steps = [
    { key: 'record', title: t('addStaff.rail.recordT'), done: missing.length === 0, sub: staffId ? (missing.length ? t('addStaff.rail.recordTodo', { id: staffId, what: missingText }) : t('addStaff.rail.recordDone', { id: staffId })) : t('addStaff.rail.recordTodo', { id: '—', what: missingText }), todo: missing.length > 0 && !!staffId },
    { key: 'role', title: t('addStaff.rail.roleT'), done: !!form.job, sub: form.job ? t('addStaff.rail.roleDone', { job: jobName, date: form.hireDate ? format(form.hireDate, 'monthDay') : '' }) : t('addStaff.rail.roleTodo'), todo: false },
    editing
      ? { key: 'login', title: t('addStaff.rail.loginT'), done: login === 'active', sub: loginText, todo: false }
      : { key: 'login', title: t('addStaff.rail.loginT'), done: sending || linking, sub: linking ? t('addStaff.link.rail') : sending ? t('addStaff.rail.loginNow') : t(`addStaff.rail.loginLater2.${pron}`), todo: false },
    ...(isTeacher || !form.job
      ? [
          editing
            ? { key: 'rooms', title: t('addStaff.rail.roomsT'), done: rooms > 0, sub: rooms > 0 ? t('addStaff.edit.rooms', { count: rooms, n: n(rooms) }) : t('addStaff.edit.roomsNone'), todo: false }
            : { key: 'rooms', title: t('addStaff.rail.roomsT'), done: false, sub: form.classroomsNow ? t('addStaff.rail.roomsNow') : t(`addStaff.rail.roomsLater.${pron}`), todo: false },
        ]
      : []),
  ]
  const doneCount = steps.filter((s) => s.done).length
  // The dock's line: the job, then when they start (only once a job is picked, so it never opens on a lone "·").
  const dockParts = [jobName, jobName && startsOn ? t('addStaff.dock.starts', { date: startsOn }) : ''].filter(Boolean)
  const registerFilled = !!(form.emisStaffId.trim() && !errors.emisStaffId)
  let section = 0
  const next = () => ++section

  return (
    <div className="flex min-h-full flex-col gap-6 px-6 pt-6">
      <header className="flex flex-wrap items-center gap-4 rounded-2xl bg-[rgb(var(--area-people-soft)/0.7)] px-5 py-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[rgb(var(--area-people))] text-[rgb(var(--background-secondary))]" aria-hidden="true">
          {editing ? <UserPen className="h-6 w-6" /> : <UserPlus className="h-6 w-6" />}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{pageTitle}</h1>
          <p className="max-w-xl text-sm text-[rgb(var(--text-secondary))]">{editing ? t('addStaff.edit.sub') : t('addStaff.sub')}</p>
        </div>
        {schoolName && (
          <span className="flex items-center gap-2.5 rounded-xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary)/0.7)] px-3.5 py-2">
            <Building2 className="h-4 w-4 text-[rgb(var(--text-secondary))]" aria-hidden="true" />
            <span className="flex flex-col leading-tight">
              <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{schoolName}</b>
              <span className="text-xs text-[rgb(var(--text-secondary))]">{t('addStaff.onStaff', { n: n(roster.counts.onStaff) })}</span>
            </span>
          </span>
        )}
        {!shellCancel && <button type="button" className={cn(tonal('neutral', 'md'))} onClick={cancel}>{t('addStaff.cancel')}</button>}
      </header>

      {hasRefusal && (
        <div id="add-error" className="flex flex-col gap-3 scroll-mt-6">
          {serverError && <InlineAlert variant="danger" role="alert">{serverError}</InlineAlert>}
          {lockedFields.length > 0 && (
            <InlineAlert variant="warning" role="alert" title={t('addStaff.edit.notEditable')}>
              <ul className="list-disc pl-4">
                {lockedFields.map((field) => <li key={field}>{t(`addStaff.edit.lockedField.${field}`, { defaultValue: field })}</li>)}
              </ul>
            </InlineAlert>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-8">
          <section className="flex flex-col gap-4" aria-labelledby="add-who">
            <RuleHead n={next()} id="add-who" done={!!(form.firstName.trim() && form.lastSurname.trim())} title={t('addStaff.who.title')} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label={t('addStaff.who.first')} required error={show('firstName')} controlId="add-first">
                <Input id="add-first" value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} autoComplete="given-name" />
              </Field>
              <Field label={t('addStaff.who.middle')} optionalText={t('addStaff.optional')} controlId="add-middle">
                <Input id="add-middle" value={form.middleName} onChange={(e) => set({ middleName: e.target.value })} autoComplete="additional-name" />
              </Field>
              <Field label={t('addStaff.who.last')} required error={show('lastSurname')} controlId="add-last">
                <Input id="add-last" value={form.lastSurname} onChange={(e) => set({ lastSurname: e.target.value })} autoComplete="family-name" />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
              <SchoolDateField label={t('addStaff.who.dob')} id="add-born" value={form.birthDate ?? ''} onChange={(d) => set({ birthDate: d })} defaultYearsBack={STAFF_DOB_YEARS_BACK} pastOnly />
              <div className="flex flex-col gap-1.5">
                <Label id="add-gender" optional={t('addStaff.optional')}>{t('addStaff.who.gender')}</Label>
                <Segmented labelId="add-gender" value={form.gender} options={GENDERS.map((g) => ({ value: g, label: t(`addStaff.gender.${g}`) }))} onChange={(g) => set({ gender: g })} />
              </div>
            </div>
            {editing && (
              <Field label={t('addStaff.who.staffId')} optionalText={null} readOnly helperText={t('addStaff.edit.staffIdHint')} controlId="add-staff-id">
                <Input id="add-staff-id" className="font-mono" value={staffId || '—'} readOnly />
              </Field>
            )}
            {match && (
              <div role="note" className={cn('flex items-start gap-3 rounded-xl px-4 py-3 text-sm leading-5', SOFT.neutral)}>
                <Users className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <b className="font-semibold">{t('addStaff.dup.left', { name: match.name })}</b>{' '}
                  {match.today.kind === 'left'
                    ? t(`addStaff.dup.${match.today.on ? 'leftMore' : 'leftMoreUndated'}.${pronounsOf(match.staff.gender as Gender | undefined)}`, { name: match.name, date: match.today.on ? format(match.today.on, 'medium') : '', what: [t(jobKey(match.staff.role), { defaultValue: match.staff.role }), match.staff.title, staffCode(match.staff)].filter(Boolean).join(' · ') })
                    : t('addStaff.dup.onStaff', { name: match.name, what: [t(jobKey(match.staff.role), { defaultValue: match.staff.role }), staffCode(match.staff)].filter(Boolean).join(' · ') })}{' '}
                  {match.today.kind === 'left' && !match.staff.archivedAt ? (
                    <button type="button" className="font-semibold underline" onClick={() => setRehire(match.staff)}>{t('addStaff.dup.rehire')}</button>
                  ) : (
                    <button type="button" className="font-semibold underline" onClick={() => void navigate({ to: '/staff/$staffId', params: { staffId: match.id } })}>{t('addStaff.dup.open')}</button>
                  )}
                  {' · '}
                  <button type="button" className="underline" onClick={() => setNotThem(match.id)}>{t('addStaff.dup.someoneElse')}</button>
                </span>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-4" aria-labelledby="add-job">
            <RuleHead
              n={next()}
              id="add-job"
              done={!!form.job}
              title={t('addStaff.job.title')}
              hint={editing ? undefined : schoolName ? t(`addStaff.job.for.${pron}`, { school: schoolName }) : t(`addStaff.job.forHere.${pron}`)}
            />
            <JobPicker value={form.job} onChange={(job) => set({ job })} disabled={editing} invalid={!!show('job')} describedBy={show('job') ? 'add-job-error' : editing ? 'add-job-locked' : undefined} />
            {show('job') && <p id="add-job-error" className="text-sm font-semibold text-[rgb(var(--state-danger-fg))]">{show('job')}</p>}
            {editing && (
              <Note>
                <span id="add-job-locked">{t('addStaff.edit.jobLocked')}</span>
                <button type="button" className={LINK} onClick={toTab('work')}>{t('addStaff.edit.jobOpenWork')}</button>
              </Note>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.job.jobTitle')} optionalText={t('addStaff.optional')} helperText={t('addStaff.job.titleHint')} controlId="add-title">
                <Input id="add-title" value={form.title} placeholder={t('addStaff.job.titlePh')} onChange={(e) => set({ title: e.target.value })} />
              </Field>
              {editing && !hireDateEditable ? (
                <Field label={t('addStaff.job.starts')} optionalText={null} readOnly helperText={t('addStaff.edit.startsLocked')} controlId="add-starts">
                  <Input id="add-starts" value={startsOn || '—'} readOnly />
                </Field>
              ) : (
                <SchoolDateField
                  label={t('addStaff.job.starts')}
                  id="add-starts"
                  required
                  value={form.hireDate}
                  onChange={(d) => set({ hireDate: d })}
                  error={show('hireDate')}
                  helpText={form.hireDate ? (inDays > 0 ? t('addStaff.job.inDays', { count: inDays, n: n(inDays) }) : inDays === 0 ? t('addStaff.job.startsToday') : undefined) : undefined}
                />
              )}
            </div>
            <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
              <div className="flex flex-col gap-1.5">
                <Label id="add-works">{t('addStaff.job.works')}</Label>
                <Segmented labelId="add-works" value={form.employmentType} options={WORKS.map((w) => ({ value: w, label: t(`profile.works.${w}`) }))} onChange={(w) => set({ employmentType: w })} />
              </div>
              {(departments.length > 0 || !!form.departmentId) && (
                <Select
                  label={t('addStaff.job.department')}
                  optionalText={t('addStaff.optional')}
                  controlId="add-department"
                  placeholder={t('addStaff.job.pickDepartment')}
                  value={form.departmentId || null}
                  options={departments.map((d) => ({ value: d.id, label: `${d.name} (${d.code})` }))}
                  onChange={(v) => set({ departmentId: v ?? '' })}
                />
              )}
            </div>
            {editing && (
              <Note>
                <span>{t('addStaff.edit.status', { status: statusLabel(t, staff.employmentStatus) })}</span>
                <button type="button" className={LINK} onClick={() => setStatusOpen(true)}>{t('staffLook.changeStatus')}</button>
              </Note>
            )}
            {isTeacher && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label id="add-teaches">{t('addStaff.job.teaches')}</Label>
                  <div className="flex flex-wrap gap-2" role="group" aria-labelledby="add-teaches">
                    {subjects.map((s) => (
                      <ChoiceChip key={s.key} role="checkbox" on={form.subjects.includes(s.label)} tone="neutral" icon={SUBJECT_ICON[s.key]} onClick={() => toggleSubject(s.label)}>{s.label}</ChoiceChip>
                    ))}
                    {custom.map((s) => (
                      <ChoiceChip key={s} role="checkbox" on tone="neutral" icon={<b className="text-xs font-bold">{s.charAt(0)}</b>} onClick={() => toggleSubject(s)}>{s}</ChoiceChip>
                    ))}
                    {newSubject === null ? (
                      <button type="button" onClick={() => setNewSubject('')} className={cn('inline-flex h-10 items-center gap-2 rounded-full border border-dashed border-[rgb(var(--border-primary)/0.6)] pl-1 pr-3.5 text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]', FOCUS)}>
                        <span className={cn('grid h-8 w-8 place-items-center rounded-full', SOFT.neutral)} aria-hidden="true"><Plus className="h-4 w-4" /></span>
                        {t('addStaff.job.another')}
                      </button>
                    ) : (
                      <Input
                        autoFocus
                        aria-label={t('addStaff.job.another')}
                        className="h-10 w-full sm:w-48"
                        value={newSubject}
                        placeholder={t('addStaff.job.anotherPh')}
                        onChange={(e) => setNewSubject(e.target.value)}
                        onBlur={() => setNewSubject(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            const v = newSubject.trim()
                            if (v && !form.subjects.includes(v)) set({ subjects: [...form.subjects, v] })
                            setNewSubject(null)
                          } else if (e.key === 'Escape') setNewSubject(null)
                        }}
                      />
                    )}
                  </div>
                </div>
                {!editing && (
                  <div className="flex flex-col gap-1.5">
                    <Label id="add-rooms">{t('addStaff.job.classrooms')}</Label>
                    <Segmented labelId="add-rooms" value={form.classroomsNow ? 'now' : 'later'} options={[{ value: 'later', label: t(`addStaff.job.later.${pron}`) }, { value: 'now', label: t('addStaff.job.pickNow') }]} onChange={(v) => set({ classroomsNow: v === 'now' })} />
                    <p className="text-xs text-[rgb(var(--text-secondary))]">{t('addStaff.job.classroomsHint')}</p>
                  </div>
                )}
              </>
            )}
          </section>

          <section className="flex flex-col gap-4" aria-labelledby="add-contact">
            <RuleHead n={next()} id="add-contact" done={!!form.email.trim() && !errors.email && phoneOk} title={t('addStaff.contact.title')} hint={t(`addStaff.contact.reach.${pron}`)} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.contact.mobile')} optionalText="" error={show('phone')} controlId="add-phone">
                <span className="flex items-stretch">
                  {isPabson && <span className="grid place-items-center rounded-l-xl border border-r-0 border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 text-sm text-[rgb(var(--text-secondary))]">+977</span>}
                  <Input id="add-phone" type="tel" inputMode="tel" className={cn(isPabson && 'rounded-l-none')} value={form.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" aria-invalid={!!show('phone') || undefined} />
                </span>
              </Field>
              {emailLocked ? (
                <Field label={t('addStaff.contact.email')} optionalText={null} readOnly helperText={login === 'invited' ? <>{t('addStaff.edit.emailLocked')} <button type="button" className={LINK} onClick={toTab('access')}>{t('addStaff.edit.emailOpenAccess')}</button></> : t('addStaff.edit.emailLockedUsed')} controlId="add-email">
                  <Input id="add-email" type="email" value={shownEmail(form.email) ?? t('changeEmail.placeholderAddress')} readOnly />
                </Field>
              ) : (
                <Field label={t('addStaff.contact.email')} optionalText={t('addStaff.contact.emailNeeded')} required error={show('email')} controlId="add-email">
                  <Input
                    id="add-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => {
                      set({ email: e.target.value })
                      setFoundLogin(null)
                      setEmailTaken(null)
                    }}
                    onBlur={() => void checkEmail()}
                    autoComplete="email"
                  />
                </Field>
              )}
            </div>
            {emailLocked && (
              <p className="-mt-2 text-xs text-[rgb(var(--text-secondary))]">
                <button type="button" className={LINK} onClick={toTab('access')}>{t('addStaff.edit.openAccess')}</button>
              </p>
            )}
            {emailTaken && (
              <InlineAlert variant="warning">
                <span className="flex flex-wrap items-center gap-2">
                  {t('addStaff.contact.duplicate', { name: `${emailTaken.firstName} ${emailTaken.lastSurname}` })}
                  <button type="button" className="font-semibold underline" onClick={leave(() => void navigate({ to: '/staff/$staffId', params: { staffId: emailTaken.staffId } }))}>{t('addStaff.contact.openThem')}</button>
                </span>
              </InlineAlert>
            )}
            {foundLogin && (
              <InlineAlert variant="info" title={t('addStaff.link.found', { name: loginName })}>
                {t('addStaff.link.foundMore')}
              </InlineAlert>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {isPabson ? (
                <Select
                  label={t('addStaff.contact.province')}
                  optionalText=""
                  controlId="add-province"
                  placeholder={t('addStaff.contact.pickProvince')}
                  value={form.province || null}
                  options={NEPAL_PROVINCES.map((p) => ({ value: p.nameEn, label: i18n.language.startsWith('ne') && p.nameNe ? p.nameNe : p.nameEn }))}
                  onChange={(v) => set({ province: v ?? '' })}
                />
              ) : (
                <Field label={t('addStaff.contact.state')} optionalText="" controlId="add-province">
                  <Input id="add-province" value={form.province} onChange={(e) => set({ province: e.target.value })} autoComplete="address-level1" />
                </Field>
              )}
              <Field label={isPabson ? t('addStaff.contact.municipality') : t('addStaff.contact.city')} optionalText="" controlId="add-muni">
                <Input id="add-muni" value={form.municipality} onChange={(e) => set({ municipality: e.target.value })} autoComplete="address-level2" />
              </Field>
              <Field label={isPabson ? t('addStaff.contact.ward') : t('addStaff.contact.street')} optionalText="" controlId="add-street">
                <Input id="add-street" value={form.street} onChange={(e) => set({ street: e.target.value })} autoComplete="street-address" />
              </Field>
            </div>
            <Field label={t('addStaff.contact.emergency')} optionalText={t('addStaff.optional')} error={show('emergency')} controlId="add-emergency">
              <Input id="add-emergency" value={form.emergency} placeholder={t('addStaff.contact.emergencyPh')} onChange={(e) => set({ emergency: e.target.value })} />
            </Field>
          </section>

          {isPabson && (
            <section className="flex flex-col gap-4" aria-labelledby="add-register">
              <RuleHead n={next()} id="add-register" done={registerFilled} title={t('addStaff.register.title')} hint={t('addStaff.register.hint')} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label={t('addStaff.register.staffId')} optionalText={t('addStaff.optional')} helperText={t('addStaff.register.staffIdHelp')} error={show('emisStaffId')} controlId="add-emis">
                  <Input id="add-emis" inputMode="numeric" maxLength={16} className="font-mono" value={form.emisStaffId} onChange={(e) => set({ emisStaffId: e.target.value.replace(/\s/g, '') })} />
                </Field>
                <Select
                  label={t('addStaff.register.nationality')}
                  optionalText={t('addStaff.optional')}
                  controlId="add-nationality"
                  placeholder={t('addStaff.register.pick')}
                  clearable
                  value={form.nationality || null}
                  options={[...NATIONALITIES, ...(form.nationality && !(NATIONALITIES as readonly string[]).includes(form.nationality) ? [form.nationality] : [])].map((c) => ({ value: c, label: t(`addStaff.register.nationalities.${c}`, { defaultValue: c }) }))}
                  onChange={(v) => set({ nationality: v ?? '' })}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Select
                  label={t('addStaff.register.maritalStatus')}
                  optionalText={t('addStaff.optional')}
                  controlId="add-marital"
                  placeholder={t('addStaff.register.pick')}
                  clearable
                  value={form.maritalStatus || null}
                  options={MARITAL_STATUSES.map((v) => ({ value: v, label: t(`addStaff.register.maritalStatuses.${v}`) }))}
                  onChange={(v) => set({ maritalStatus: (v ?? '') as AddStaffForm['maritalStatus'] })}
                />
                <Select
                  label={t('addStaff.register.appointmentType')}
                  optionalText={t('addStaff.optional')}
                  controlId="add-appointment"
                  placeholder={t('addStaff.register.pick')}
                  clearable
                  value={form.appointmentType || null}
                  options={APPOINTMENT_TYPES.map((v) => ({ value: v, label: t(`addStaff.register.appointmentTypes.${v}`) }))}
                  onChange={(v) => set({ appointmentType: (v ?? '') as AddStaffForm['appointmentType'] })}
                />
                <SchoolDateField label={t('addStaff.register.appointmentDate')} id="add-appointed" value={form.appointmentDate} onChange={(d) => set({ appointmentDate: d })} helpText={t('addStaff.register.appointmentDateHelp')} />
              </div>
            </section>
          )}

          <section className="flex flex-col gap-3" aria-labelledby="add-login">
            {editing ? (
              <>
                <RuleHead n={next()} id="add-login" done={login === 'active'} title={t('addStaff.login.title')} />
                <Note>
                  <span>{loginText}</span>
                  {login === 'none' && canGiveLogin(staff) ? (
                    <button type="button" className={LINK} onClick={() => setGiveLoginOpen(true)}>{t('staffLook.do.giveLogin')}</button>
                  ) : login === 'invited' && staff.userId ? (
                    <button type="button" className={LINK} onClick={() => void sendAgain()}>{t('staffLook.do.resendLogin')}</button>
                  ) : login !== 'none' ? (
                    <button type="button" className={LINK} onClick={toTab('access')}>{t('addStaff.edit.manageLogin')}</button>
                  ) : null}
                </Note>
              </>
            ) : foundLogin ? (
              <>
                <RuleHead n={next()} id="add-login" done={linking} title={t('addStaff.login.title')} />
                <Label id="add-link">{t('addStaff.link.label')}</Label>
                <Segmented
                  labelId="add-link"
                  value={linkLogin ? 'link' : 'later'}
                  options={[{ value: 'link', label: t('addStaff.link.now') }, { value: 'later', label: t('addStaff.login.later') }]}
                  onChange={(v) => setLinkLogin(v === 'link')}
                />
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  {linkLogin ? t('addStaff.link.goes', { name: loginName, email: foundLogin.email }) : t('addStaff.link.notNow')}
                  {linkLogin && signIn && <> {t('addStaff.link.adds', { role: t(`lifecycle.schoolRole.${signIn}`) })}</>}
                </p>
              </>
            ) : (
              <>
                <RuleHead n={next()} id="add-login" done={sending} title={t('addStaff.login.title')} hint={t('addStaff.login.hint')} />
                <Label id="add-send">{t('addStaff.login.send')}</Label>
                <Segmented
                  labelId="add-send"
                  value={form.sendLogin ? 'now' : 'later'}
                  options={[{ value: 'now', label: t('addStaff.login.now') }, { value: 'later', label: t('addStaff.login.later') }]}
                  onChange={(v) => set({ sendLogin: v === 'now' })}
                />
                {form.sendLogin && placeholderEmail && <InlineAlert variant="warning">{t('addStaff.login.placeholder')}</InlineAlert>}
                <p className="text-xs text-[rgb(var(--text-secondary))]">
                  {sending ? t('addStaff.login.goes', { email: form.email.trim() || t('addStaff.rail.theirEmail') }) : t(`addStaff.login.notNow.${pron}`)}
                  {signIn && <> {t('addStaff.login.signsInAs', { role: t(`lifecycle.schoolRole.${signIn}`) })}</>}
                </p>
              </>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-3 xl:sticky xl:top-4" aria-label={editing ? t('addStaff.edit.railLabel') : t('addStaff.rail.label')}>
          <h2 className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{editing ? t('addStaff.edit.railLabel') : t('addStaff.rail.label')}</h2>
          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--tint-soft)/0.35)]">
            <div className="flex items-center justify-between gap-3 border-b border-[rgb(var(--border-primary)/0.25)] px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-secondary))]">
              <span className="truncate">{t('addStaff.rail.cardHead', { school: schoolName ?? '' }).replace(/^ · /, '')}</span>
              <span className="font-mono">{staffId || '—'}</span>
            </div>
            <div className="flex items-center gap-4 px-4 py-4">
              <span className="flex h-24 w-20 shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[rgb(var(--border-primary))] text-xs text-[rgb(var(--text-tertiary))]">
                <User className="h-5 w-5" aria-hidden="true" />
                {t('addStaff.rail.photo')}
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <b className="text-lg font-bold leading-6 text-[rgb(var(--text-primary))]">{name || t('addStaff.rail.noName')}</b>
                <span className="text-sm text-[rgb(var(--text-secondary))]">{[jobName, titleOf(form)].filter(Boolean).join(' · ') || t('addStaff.rail.noJob')}</span>
                <span><Chip tone="neutral" className="bg-transparent shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]">{t(`profile.works.${form.employmentType}`)}</Chip></span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-dashed border-[rgb(var(--border-primary)/0.5)] px-4 py-2.5 text-xs text-[rgb(var(--text-secondary))]">
              <span className="truncate">{schoolName}</span>
              {startsOn && <span>{t('addStaff.rail.starts', { date: startsOn })}</span>}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
            <div className="flex items-center gap-3 border-b border-[rgb(var(--border-secondary))] px-4 py-3">
              <h3 className="text-base font-bold text-[rgb(var(--text-primary))]">{t('addStaff.rail.dayOne')}</h3>
              <span className="flex gap-1" aria-hidden="true">
                {steps.map((s) => <i key={s.key} className={cn('block h-2.5 w-2.5 rounded-full', s.done ? 'bg-[rgb(var(--state-success-border))]' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-border))]')} />)}
              </span>
              <b className="text-xs font-semibold text-[rgb(var(--text-secondary))]">{t('addStaff.rail.count', { n: n(doneCount), of: n(steps.length) })}</b>
            </div>
            <ul className="flex flex-col gap-1 p-2">
              {steps.map((s) => (
                <li key={s.key} className={cn('flex items-start gap-3 rounded-xl px-2.5 py-2', s.todo && SOFT.warning)}>
                  <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full', s.done ? SOFT.success : s.todo ? 'shadow-[inset_0_0_0_1.5px_currentColor]' : '')} aria-hidden="true">
                    {s.done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : s.todo ? <b className="text-xs">!</b> : null}
                  </span>
                  <span className="flex min-w-0 flex-col leading-tight">
                    <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{s.title}</b>
                    <span className="text-xs text-[rgb(var(--text-secondary))]">{s.sub}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs leading-5 text-[rgb(var(--text-secondary))]">
            {editing ? (
              <>{t('addStaff.rail.noteA')} <b className="font-semibold text-[rgb(var(--text-primary))]">{t('addStaff.edit.save')}</b>.</>
            ) : (
              <>{t('addStaff.rail.noteA')} <b className="font-semibold text-[rgb(var(--text-primary))]">{t('addStaff.save')}</b>. {t('addStaff.rail.noteB')}</>
            )}
          </p>
        </aside>
      </div>

      <StickySaveBar
        layout="inline"
        summary={
          name || dockParts.length > 0 ? (
            <span className="block min-w-0 truncate font-normal text-[rgb(var(--text-secondary))]">
              {name && <b className="font-semibold text-[rgb(var(--text-primary))]">{name}</b>}
              {dockParts.map((p, i) => <span key={i}>{name || i > 0 ? ' · ' : ''}{p}</span>)}
            </span>
          ) : undefined
        }
        status={
          tried && Object.keys(errors).length > 0
            ? t('addStaff.fix', { count: Object.keys(errors).length })
            : editing
              ? dirty
                ? t('addStaff.edit.unsaved')
                : undefined
              : name && !phoneOk
                ? t('addStaff.dock.toFinish', { count: 1, n: n(1), what: t('addStaff.rail.whatMobile') })
                : undefined
        }
        statusTone={tried && Object.keys(errors).length > 0 ? 'danger' : 'warning'}
        leading={editing ? undefined : <Switch checked={another} onChange={setAnother} label={t('addStaff.dock.another')} size="sm" />}
        secondary={editing ? { label: t('addStaff.cancel'), onPress: cancel } : undefined}
        primary={{
          label: editing ? t('addStaff.edit.save') : linking ? t('addStaff.link.save') : sending ? t('addStaff.saveSend') : t('addStaff.save'),
          onPress: () => void submit(),
          disabled: saving,
          busy: saving,
        }}
      />

      {rehire && <EmploymentStatusDialog staff={rehire} initialStatus="active" onClose={() => setRehire(null)} />}
      {editing && statusOpen && <EmploymentStatusDialog staff={staff} onClose={() => setStatusOpen(false)} />}
      {editing && giveLoginOpen && <GiveLoginDialog staff={staff} row={row} onClose={() => setGiveLoginOpen(false)} />}
      {confirmSheet}
    </div>
  )
}
