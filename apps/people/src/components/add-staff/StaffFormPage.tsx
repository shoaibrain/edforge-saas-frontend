/**
 * People › Edit staff (/people/staff/$staffId/edit): one task page. Who → Job →
 * Contact (→ Government register, PABSON) → Login under numbered rule
 * headings, with the staff card beside them.
 *
 * The form is read from the record (`formFromStaff`) and only what changed is
 * sent (`toUpdateStaff`). The staff ID is shown, never changed. The start date
 * can be corrected until the person first leaves or is rehired
 * (`canEditHireDate`); after that it is shown only, since a rehire is a status
 * change. The job belongs to a school assignment (Work tab), the employment
 * status to its own change flow, and the login to the Access tab, so none of
 * them is edited here; the email is read-only once there is a login.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, FlaskConical, Globe, Monitor, Plus, Shapes, Sigma } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useConfirm } from '../people-ui/confirm'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { isUnansweredWrite, readApiError } from '@edforge/api-client/errors'
import { shownEmail } from '@edforge/types'
import { IdCard, InlineAlert, PAPER, StickySaveBar, brandFromSchool, cn, isVersionConflict, onVersionConflict, useTaskFrame, type SchoolBrandSource } from '@edforge/ui'
import { Field, Input, NativeSelect } from '@edforge/ui/forms'
import { NEPAL_PROVINCES, type StaffResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../../lib/api'
import { useActiveSchoolId } from '../../stores/app.store'
import { staffService } from '../../services/staff.service'
import { parseApiError } from '../../services/people.service'
import { invalidatePeople, staffKeys, useStaffEmploymentHistory } from '../../hooks/useStaff'
import { useDepartments } from '../../hooks/useDepartments'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { useSchools } from '../../hooks/useSchools'
import { useIsTenantAdmin } from '@edforge/abac'
import { useStaffRights } from '../../hooks/useStaffRights'
import { canEditHireDate, canGiveLogin, statusLabel } from '../../lib/staff-lifecycle'
import {
  APPOINTMENT_TYPES,
  MARITAL_STATUSES,
  NATIONALITIES,
  addStaffErrors,
  buildRoster,
  formFromStaff,
  isNepalMobile,
  jobKey,
  staffCode,
  teaches,
  titleOf,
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
import { SOFT } from '../people-ui/tones'
import { EmploymentStatusDialog, GiveLoginDialog, resendFailed } from '../staff'

/** The paper's colour until the school sets its own. */
const CARD_COLOR = PAPER.inkSoft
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold', done ? SOFT.success : SOFT.neutral)} aria-hidden="true">
        {done ? <Check className="h-4 w-4" strokeWidth={3} /> : n}
      </span>
      <h2 id={id} className="text-base font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
      {hint && <span className="text-sm text-[rgb(var(--text-secondary))]">{hint}</span>}
    </div>
  )
}

/** One step of the page, as drawn: a plain card, no rule or border. */
const STEP = 'flex flex-col gap-4 rounded-2xl bg-[rgb(var(--background-secondary))] p-4 md:p-5'

const Label = ({ id, children, optional }: { id?: string; children: ReactNode; optional?: string }) => (
  <span id={id} className="text-sm font-medium text-[rgb(var(--text-primary))]">{children}{optional && <span className="font-normal text-[rgb(var(--text-tertiary))]"> {optional}</span>}</span>
)

/** A one-line note in a form section, with the place the thing is changed instead. */
const Note = ({ children }: { children: ReactNode }) => (
  <p className={cn('flex flex-wrap items-center gap-x-1.5 rounded-xl px-3.5 py-2.5 text-sm leading-5', SOFT.neutral)}>{children}</p>
)

export interface StaffFormProps {
  staff: StaffResponseDto
  /** The profile tab Edit was opened from; Save and Cancel go back to it. */
  from?: ProfileTab
}

export function StaffFormPage({ staff, from }: StaffFormProps) {
  const { t, i18n } = useTranslation('people')
  const { ask, sheet: confirmSheet } = useConfirm()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const activeSchoolId = useActiveSchoolId()
  const schoolId = staff.primarySchoolId
  // Edit needs edit:staff at the school (Principal or a TenantAdmin).
  const { canEditStaff } = useStaffRights(schoolId)
  // Sign-ins are the organization admin's: nobody else is offered one.
  const givesLogins = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const isPabson = archetype === 'PABSON'
  const { today, format } = useSchoolDate()
  const { schoolMap } = useSchools()
  const roster = usePeopleRoster(activeSchoolId, { classrooms: true })
  const { data: departments = [] } = useDepartments(schoolId ?? undefined)
  const { data: history } = useStaffEmploymentHistory(staff.staffId)
  const hireDateEditable = canEditHireDate(staff, history)
  const schoolName = schoolId ? schoolMap.get(schoolId) : undefined
  // The card wears the school's own colour, crest and motto once they are set.
  const { data: school } = useQuery({ queryKey: ['schools', 'brand', schoolId], queryFn: () => apiGet<SchoolBrandSource>(`/schools/${schoolId}`), enabled: !!schoolId, staleTime: 5 * 60 * 1000 })
  const n = (v: number) => localDigits(v, i18n.language)
  const subjectKeys = isPabson ? ['prePrimary', 'english', 'nepali', 'maths', 'science', 'social', 'computer'] : ['english', 'maths', 'science', 'social', 'computer']
  const subjects = subjectKeys.map((k) => ({ key: k, label: t(`addStaff.subjects.${k}`) }))
  /** The form as the record was read — what Save compares against. */
  const [before] = useState<AddStaffForm>(() => formFromStaff(staff, { isPabson, subjects: subjects.map((s) => s.label) }))
  const [form, setForm] = useState<AddStaffForm>(before)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [newSubject, setNewSubject] = useState<string | null>(null)
  const [emailTaken, setEmailTaken] = useState<StaffResponseDto | null>(null)
  /** One lookup per email typed. */
  const lookup = useRef<{ email: string; found: Promise<StaffResponseDto | null> } | null>(null)
  const [statusOpen, setStatusOpen] = useState(false)
  const [giveLoginOpen, setGiveLoginOpen] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [lockedFields, setLockedFields] = useState<string[]>([])

  const savedName = [staff.firstName, staff.lastSurname].filter(Boolean).join(' ')
  const pageTitle = t('addStaff.edit.title', { name: savedName })
  // The trail reads People › Staff › <name> › Edit ("edit" has its own nav label).
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: staff.staffId, label: savedName } }))
  }, [staff.staffId, savedName])
  const errors = useMemo(() => {
    const e = addStaffErrors(form, { isPabson })
    // A locked start date isn't edited here, so a record without one can't be stopped by it.
    if (!hireDateEditable) delete e.hireDate
    return e
  }, [form, isPabson, hireDateEditable])
  const patch = useMemo(() => toUpdateStaff(before, form, { isPabson, hireDateEditable }), [before, form, isPabson, hireDateEditable])
  // What Save would send.
  const dirty = Object.keys(patch).length > 0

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
  const name = [form.firstName.trim(), form.middleName.trim(), form.lastSurname.trim()].filter(Boolean).join(' ')
  const staffId = staffCode(staff) ?? ''
  const isTeacher = !!form.job && teaches(form.job)
  const jobName = form.job ? t(jobKey(form.job), { defaultValue: form.job }) : ''
  const startsOn = form.hireDate ? format(form.hireDate, 'medium') : ''
  const inDays = form.hireDate ? Math.round((Date.parse(form.hireDate) - Date.parse(today)) / 86_400_000) : 0

  // The person as the profile reads them (login, classrooms), from the same roster.
  const row = roster.rows.find((r) => r.id === staff.staffId) ?? buildRoster({ staff: [staff], schoolId: staff.primarySchoolId, leaves: [], today })[0]
  // A login the roster couldn't resolve counts as one when a user is linked.
  const login = !row ? 'none' : row.login === 'unknown' ? (staff.userId ? 'active' : 'none') : row.login
  const emailLocked = login !== 'none'

  const phoneOk = !!form.phone.trim() && (isPabson ? isNepalMobile(form.phone) : !errors.phone)

  /** Back to the profile, on the tab Edit was opened from. */
  const backToProfile = () => {
    void navigate({ to: '/staff/$staffId', params: { staffId: staff.staffId }, search: from && from !== 'overview' ? { tab: from } : {} })
  }
  /** Leave the page; asks first when there are unsaved changes. */
  const leave = (go: () => void) => async () => {
    if (dirty && !(await ask({ title: t('common.phone.discardTitle'), body: t('common.phone.discardBody'), confirmLabel: t('common.phone.discard'), cancelLabel: t('common.phone.keepEditing'), tone: 'danger' }))) return
    go()
  }
  const toTab = (tab: ProfileTab) => leave(() => void navigate({ to: '/staff/$staffId', params: { staffId: staff.staffId }, search: { tab } }))
  const cancel = leave(backToProfile)

  /** A warning when another staff record already holds the email. */
  const checkEmail = async () => {
    const email = form.email.trim().toLowerCase()
    if (!email || errors.email || email === before.email.trim().toLowerCase()) {
      setEmailTaken(null)
      return
    }
    if (lookup.current?.email !== email) {
      lookup.current = { email, found: staffService.getStaffByEmail(email).then((s) => (s && s.staffId !== staff.staffId ? s : null), () => null) }
    }
    const found = await lookup.current.found
    if (lookup.current?.email === email) setEmailTaken(found)
  }

  const sendAgain = async () => {
    if (!staff.userId) return
    try {
      await staffService.sendInvitation(staff.userId)
      toast.success(t('staffLook.sent', { name: savedName }))
      invalidatePeople(qc)
    } catch (err) {
      resendFailed(err, { t, queryClient: qc, openAccess: toTab('access') })
    }
  }

  const failed = (err: unknown) => {
    if (isVersionConflict(err)) {
      void onVersionConflict(qc, [staffKeys.detail(staff.staffId), staffKeys.lists()], t('common:conflict.reloaded'))
      backToProfile()
      return
    }
    if (isUnansweredWrite(err)) {
      invalidatePeople(qc)
      setServerError(t('common:unanswered'))
      return
    }
    const { code, payload } = readApiError(err)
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
    if (!dirty) return backToProfile()
    setSaving(true)
    try {
      await staffService.updateStaff(staff.staffId, patch)
      invalidatePeople(qc)
      toast.success(t('addStaff.edit.saved'))
      backToProfile()
    } catch (err) {
      failed(err)
    } finally {
      setSaving(false)
    }
  }

  // The shell's task bar carries the title and Cancel on a phone and a tablet in the hand (FS-8): one Cancel per screen.
  const shellCancel = useTaskFrame({ title: pageTitle, onCancel: cancel })

  if (!canEditStaff) {
    return (
      <div className="p-6">
        <InlineAlert variant="info">{t('addStaff.edit.adminOnly')}</InlineAlert>
      </div>
    )
  }

  const custom = form.subjects.filter((s) => !subjects.some((x) => x.label === s))
  const toggleSubject = (label: string) => set({ subjects: form.subjects.includes(label) ? form.subjects.filter((s) => s !== label) : [...form.subjects, label] })
  const loginText = t(`addStaff.edit.login.${login}`)
  const rooms = row?.teaching.classrooms.length ?? 0

  const steps = [
    { key: 'role', title: t('addStaff.rail.roleT'), sub: form.job ? t('addStaff.rail.roleDone', { job: jobName, date: form.hireDate ? format(form.hireDate, 'monthDay') : '' }) : t('addStaff.rail.roleTodo') },
    { key: 'login', title: t('addStaff.rail.loginT'), sub: loginText },
    ...(isTeacher || !form.job ? [{ key: 'rooms', title: t('addStaff.rail.roomsT'), sub: rooms > 0 ? t('addStaff.edit.rooms', { count: rooms, n: n(rooms) }) : t('addStaff.edit.roomsNone') }] : []),
  ]
  // The dock's line: the job, then when they start (only once a job is picked, so it never opens on a lone "·").
  const dockParts = [jobName, jobName && startsOn ? t('addStaff.dock.starts', { date: startsOn }) : ''].filter(Boolean)
  const registerFilled = !!(form.emisStaffId.trim() && !errors.emisStaffId)
  let section = 0
  const next = () => ++section

  return (
    <div className="flex min-h-full flex-col gap-6 px-6 pt-6">
      {/* A phone's task bar already carries the title. */}
      <header className={cn('flex flex-col gap-1', shellCancel && 'max-md:sr-only')}>
        <h1 className="title-1 m-0 text-[rgb(var(--text-primary))]">{pageTitle}</h1>
        <p className="max-w-xl text-sm text-[rgb(var(--text-secondary))]">{t('addStaff.edit.sub')}</p>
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

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <section className={STEP} aria-labelledby="add-who">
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
            <Field label={t('addStaff.who.staffId')} optionalText={null} readOnly helperText={t('addStaff.edit.staffIdHint')} controlId="add-staff-id">
              <Input id="add-staff-id" className="font-mono" value={staffId || '—'} readOnly />
            </Field>
          </section>

          <section className={STEP} aria-labelledby="add-job">
            <RuleHead
              n={next()}
              id="add-job"
              done={!!form.job}
              title={t('addStaff.job.title')}
            />
            <JobPicker value={form.job} onChange={(job) => set({ job })} disabled invalid={!!show('job')} describedBy={show('job') ? 'add-job-error' : 'add-job-locked'} />
            {show('job') && <p id="add-job-error" className="text-sm font-semibold text-[rgb(var(--state-danger-fg))]">{show('job')}</p>}
            <Note>
              <span id="add-job-locked">{t('addStaff.edit.jobLocked')}</span>
              <button type="button" className={LINK} onClick={toTab('work')}>{t('addStaff.edit.jobOpenWork')}</button>
            </Note>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.job.jobTitle')} optionalText={t('addStaff.optional')} helperText={t('addStaff.job.titleHint')} controlId="add-title">
                <Input id="add-title" value={form.title} placeholder={t('addStaff.job.titlePh')} onChange={(e) => set({ title: e.target.value })} />
              </Field>
              {!hireDateEditable ? (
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
                <NativeSelect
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
            <Note>
              <span>{t('addStaff.edit.status', { status: statusLabel(t, staff.employmentStatus) })}</span>
              <button type="button" className={LINK} onClick={() => setStatusOpen(true)}>{t('staffLook.changeStatus')}</button>
            </Note>
            {isTeacher && (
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
            )}
          </section>

          <section className={STEP} aria-labelledby="add-contact">
            <RuleHead n={next()} id="add-contact" done={!!form.email.trim() && !errors.email && phoneOk} title={t('addStaff.contact.title')} />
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
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {isPabson ? (
                <NativeSelect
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
            <section className={STEP} aria-labelledby="add-register">
              <RuleHead n={next()} id="add-register" done={registerFilled} title={t('addStaff.register.title')} hint={t('addStaff.register.hint')} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label={t('addStaff.register.staffId')} optionalText={t('addStaff.optional')} helperText={t('addStaff.register.staffIdHelp')} error={show('emisStaffId')} controlId="add-emis">
                  <Input id="add-emis" inputMode="numeric" maxLength={16} className="font-mono" value={form.emisStaffId} onChange={(e) => set({ emisStaffId: e.target.value.replace(/\s/g, '') })} />
                </Field>
                <NativeSelect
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
                <NativeSelect
                  label={t('addStaff.register.maritalStatus')}
                  optionalText={t('addStaff.optional')}
                  controlId="add-marital"
                  placeholder={t('addStaff.register.pick')}
                  clearable
                  value={form.maritalStatus || null}
                  options={MARITAL_STATUSES.map((v) => ({ value: v, label: t(`addStaff.register.maritalStatuses.${v}`) }))}
                  onChange={(v) => set({ maritalStatus: (v ?? '') as AddStaffForm['maritalStatus'] })}
                />
                <NativeSelect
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

          <section className={STEP} aria-labelledby="add-login">
            <RuleHead n={next()} id="add-login" done={login === 'active'} title={t('addStaff.login.title')} />
            <Note>
              <span>{loginText}</span>
              {!givesLogins ? null : login === 'none' && canGiveLogin(staff) ? (
                <button type="button" className={LINK} onClick={() => setGiveLoginOpen(true)}>{t('staffLook.do.giveLogin')}</button>
              ) : login === 'invited' && staff.userId ? (
                <button type="button" className={LINK} onClick={() => void sendAgain()}>{t('staffLook.do.resendLogin')}</button>
              ) : login !== 'none' ? (
                <button type="button" className={LINK} onClick={toTab('access')}>{t('addStaff.edit.manageLogin')}</button>
              ) : null}
            </Note>
          </section>
        </div>

        <aside className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-4" aria-label={t('addStaff.rail.label')}>
          <h2 className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('addStaff.rail.label')}</h2>
          <IdCard
            brand={brandFromSchool(school ?? { name: schoolName ?? '' }, CARD_COLOR)}
            kind="staff"
            width={340}
            side="both"
            name={name}
            fields={[
              { label: t('addStaff.card.role'), value: jobName || '—' },
              { label: t('addStaff.card.subjects'), value: titleOf(form) || '—' },
              { label: t('addStaff.card.staffNo'), value: staffId || '—' },
            ]}
            back={[{ label: t('addStaff.card.emergency'), value: form.emergency.trim() || '—' }]}
          />
          <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))] rounded-2xl bg-[rgb(var(--background-secondary))] px-4">
            {steps.map((x) => (
              <li key={x.key} className="flex flex-col py-3">
                <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{x.title}</b>
                <span className="text-sm text-[rgb(var(--text-secondary))]">{x.sub}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-5 text-[rgb(var(--text-secondary))]">
            {t('addStaff.rail.noteA')} <b className="font-semibold text-[rgb(var(--text-primary))]">{t('addStaff.edit.save')}</b>.
          </p>
        </aside>
      </div>

      <StickySaveBar
        summary={
          name || dockParts.length > 0 ? (
            <span className="block min-w-0 truncate font-normal text-[rgb(var(--text-secondary))]">
              {name && <b className="font-semibold text-[rgb(var(--text-primary))]">{name}</b>}
              {dockParts.map((p, i) => <span key={i}>{name || i > 0 ? ' · ' : ''}{p}</span>)}
            </span>
          ) : undefined
        }
        status={tried && Object.keys(errors).length > 0 ? t('addStaff.fix', { count: Object.keys(errors).length }) : dirty ? t('addStaff.edit.unsaved') : undefined}
        statusTone={tried && Object.keys(errors).length > 0 ? 'danger' : 'warning'}
        secondary={{ label: t('addStaff.cancel'), onPress: cancel }}
        primary={{ label: t('addStaff.edit.save'), onPress: () => void submit(), disabled: saving, busy: saving }}
      />

      {statusOpen && <EmploymentStatusDialog staff={staff} onClose={() => setStatusOpen(false)} />}
      {giveLoginOpen && <GiveLoginDialog staff={staff} row={row} onClose={() => setGiveLoginOpen(false)} />}
      {confirmSheet}
    </div>
  )
}
