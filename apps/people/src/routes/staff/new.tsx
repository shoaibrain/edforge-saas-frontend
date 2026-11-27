/**
 * People › Add staff (/people/staff/new), as on the approved canvas: one task
 * page, not a wizard. A tinted head with the school and Cancel; Who → Job →
 * Contact → Login under numbered rule headings; "What gets made" on the right
 * (the staff card and what is ready on day one); a dock that sums up the
 * person, what is left to finish, "Add another after this" and Add staff.
 *
 * The staff ID is made from the initials when the page opens and checked on
 * the server. A same-name match (people who left included) offers Rehire
 * instead. The sign-in role follows the job on the server. A login is sent
 * now or not at all.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, Check, FlaskConical, Globe, Monitor, Plus, Shapes, Sigma, User, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { useIsTenantAdmin } from '@edforge/abac'
import { InlineAlert, cn } from '@edforge/ui'
import { Field, Input, Select, Switch } from '@edforge/ui/forms'
import { NEPAL_PROVINCES, type StaffResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../stores/app.store'
import { staffService } from '../../services/staff.service'
import { parseApiError } from '../../services/people.service'
import { invalidatePeople } from '../../hooks/useStaff'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { useSchools } from '../../hooks/useSchools'
import {
  addStaffErrors,
  emptyAddStaffForm,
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
  type AddStaffField,
  type AddStaffForm,
  type EmploymentType,
  type Gender,
} from '../../lib/people'
import { JobPicker } from '../../components/add-staff/JobPicker'
import { ChoiceChip, Segmented } from '../../components/people-ui/choices'
import { SchoolDateField } from '../../components/people-ui/SchoolDateField'
import { Chip } from '../../components/people-ui/parts'
import { SOFT, tonal, type Hue } from '../../components/people-ui/tones'
import { EmploymentStatusDialog } from '../../components/staff'

const GENDERS: Gender[] = ['female', 'male', 'non_binary', 'prefer_not_to_say']
const WORKS: EmploymentType[] = ['full_time', 'part_time', 'contract', 'temporary', 'volunteer']
const SUBJECTS: Record<string, { hue: Hue; icon: ReactNode }> = {
  prePrimary: { hue: 'gold', icon: <Shapes /> },
  english: { hue: 'violet', icon: <b className="text-xs font-bold">Aa</b> },
  nepali: { hue: 'orange', icon: <b className="text-xs font-bold">क</b> },
  maths: { hue: 'blue', icon: <Sigma /> },
  science: { hue: 'teal', icon: <FlaskConical /> },
  social: { hue: 'red', icon: <Globe /> },
  computer: { hue: 'blue', icon: <Monitor /> },
}
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'

function RuleHead({ n, done, title, hint, id }: { n: number; done: boolean; title: string; hint?: string; id: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold', done ? SOFT.teal : 'bg-[rgb(var(--crayon-teal-ink))] text-[rgb(var(--background-secondary))]')} aria-hidden="true">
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

export default function StaffNewPage() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const archetype = useTenantContext().archetype ?? null
  const nepal = archetype === 'PABSON'
  const { today, format } = useSchoolDate()
  const { schoolMap } = useSchools()
  const roster = usePeopleRoster(schoolId)
  const schoolName = schoolId ? schoolMap.get(schoolId) : undefined
  const n = (v: number) => localDigits(v, i18n.language)
  const [digits, setDigits] = useState(() => String(Math.floor(1000 + Math.random() * 9000)))
  const [form, setForm] = useState<AddStaffForm>(() => emptyAddStaffForm(today))
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [another, setAnother] = useState(false)
  const [newSubject, setNewSubject] = useState<string | null>(null)
  const [emailTaken, setEmailTaken] = useState<StaffResponseDto | null>(null)
  const [notThem, setNotThem] = useState<string | null>(null)
  const [rehire, setRehire] = useState<StaffResponseDto | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const pageTitle = t('addStaff.title')
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: 'new', label: pageTitle } }))
  }, [pageTitle])
  const errors = useMemo(() => addStaffErrors(form, { nepal }), [form, nepal])
  const show = (field: AddStaffField) => (tried && errors[field] ? t(`addStaff.error.${errors[field]}`) : undefined)
  const set = (patch: Partial<AddStaffForm>) => setForm((prev) => ({ ...prev, ...patch }))
  const pron = pronounsOf(form.gender)
  const name = [form.firstName.trim(), form.middleName.trim(), form.lastSurname.trim()].filter(Boolean).join(' ')
  const staffId = staffIdFor(form.firstName, form.lastSurname, digits)
  const signIn = form.job ? suggestedSignInRole(form.job) : undefined
  const isTeacher = !!form.job && teaches(form.job)
  const jobName = form.job ? t(jobKey(form.job)) : ''
  const startsOn = form.hireDate ? format(form.hireDate, 'medium') : ''
  const inDays = form.hireDate ? Math.round((Date.parse(form.hireDate) - Date.parse(today)) / 86_400_000) : 0

  const match = roster.rows.find((r) => sameName(form, r.staff) && r.id !== notThem)
  const phoneOk = !!form.phone.trim() && (nepal ? isNepalMobile(form.phone) : !errors.phone)
  const missing = [!phoneOk && 'mobile', !form.birthDate && 'dob'].filter(Boolean) as Array<'mobile' | 'dob'>
  const missingText = missing.length === 2 ? t('addStaff.rail.whatBoth') : missing[0] === 'mobile' ? t('addStaff.rail.whatMobile') : t('addStaff.rail.whatDob')

  const checkEmail = async () => {
    const email = form.email.trim()
    if (!email || errors.email) return setEmailTaken(null)
    try {
      setEmailTaken(await staffService.getStaffByEmail(email))
    } catch {
      setEmailTaken(null)
    }
  }

  const submit = async () => {
    setTried(true)
    setServerError(null)
    if (!schoolId || Object.keys(errors).length > 0) {
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    setSaving(true)
    try {
      const dto = toCreateStaff({ ...form, staffUniqueId: staffId }, schoolId, { nepal })
      const created = form.sendLogin ? await staffService.createStaffWithUser(dto as never) : await staffService.createStaff(dto as never)
      const newId = (created as { staff?: { staffId: string }; staffId?: string }).staff?.staffId ?? (created as { staffId: string }).staffId
      invalidatePeople(qc)
      toast.success(form.sendLogin ? t('addStaff.done.withLogin', { name, email: form.email.trim() }) : t('addStaff.done.plain', { name }))
      if (another) {
        setForm(emptyAddStaffForm(today))
        setDigits(String(Math.floor(1000 + Math.random() * 9000)))
        setTried(false)
        window.scrollTo({ top: 0 })
      } else {
        void navigate({ to: '/staff/$staffId', params: { staffId: newId }, search: form.classroomsNow && isTeacher ? { tab: 'work' } : {} })
      }
    } catch (err) {
      setServerError(parseApiError(err).message)
    } finally {
      setSaving(false)
    }
  }

  if (!isAdmin) {
    return (
      <div className="p-6">
        <InlineAlert variant="info">{t('addStaff.adminOnly')}</InlineAlert>
      </div>
    )
  }

  const subjects = (nepal ? ['prePrimary', 'english', 'nepali', 'maths', 'science', 'social', 'computer'] : ['english', 'maths', 'science', 'social', 'computer']).map((k) => ({ key: k, label: t(`addStaff.subjects.${k}`) }))
  const custom = form.subjects.filter((s) => !subjects.some((x) => x.label === s))
  const toggleSubject = (label: string) => set({ subjects: form.subjects.includes(label) ? form.subjects.filter((s) => s !== label) : [...form.subjects, label] })

  const steps = [
    { key: 'record', title: t('addStaff.rail.recordT'), done: missing.length === 0, sub: staffId ? (missing.length ? t('addStaff.rail.recordTodo', { id: staffId, what: missingText }) : t('addStaff.rail.recordDone', { id: staffId })) : t('addStaff.rail.recordTodo', { id: '—', what: missingText }), todo: missing.length > 0 && !!staffId },
    { key: 'role', title: t('addStaff.rail.roleT'), done: !!form.job, sub: form.job ? t('addStaff.rail.roleDone', { job: jobName, date: form.hireDate ? format(form.hireDate, 'monthDay') : '' }) : t('addStaff.rail.roleTodo'), todo: false },
    { key: 'login', title: t('addStaff.rail.loginT'), done: form.sendLogin, sub: form.sendLogin ? t('addStaff.rail.loginNow') : t(`addStaff.rail.loginLater2.${pron}`), todo: false },
    ...(isTeacher || !form.job ? [{ key: 'rooms', title: t('addStaff.rail.roomsT'), done: false, sub: form.classroomsNow ? t('addStaff.rail.roomsNow') : t(`addStaff.rail.roomsLater.${pron}`), todo: false }] : []),
  ]
  const doneCount = steps.filter((s) => s.done).length

  return (
    <div className="flex min-h-full flex-col gap-6 px-6 pt-6">
      <header className="flex flex-wrap items-center gap-4 rounded-2xl bg-[rgb(var(--area-people-soft)/0.7)] px-5 py-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--background-secondary))]" aria-hidden="true">
          <UserPlus className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{t('addStaff.title')}</h1>
          <p className="max-w-xl text-sm text-[rgb(var(--text-secondary))]">{t('addStaff.sub')}</p>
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
        <button type="button" className={cn(tonal('muted', 'md'))} onClick={() => void navigate({ to: '/staff' })}>{t('addStaff.cancel')}</button>
      </header>

      {serverError && <InlineAlert variant="danger">{serverError}</InlineAlert>}

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex flex-col gap-8">
          <section className="flex flex-col gap-4" aria-labelledby="add-who">
            <RuleHead n={1} id="add-who" done={!!(form.firstName.trim() && form.lastSurname.trim())} title={t('addStaff.who.title')} />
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
              <SchoolDateField label={t('addStaff.who.dob')} id="add-born" value={form.birthDate ?? ''} onChange={(d) => set({ birthDate: d })} />
              <div className="flex flex-col gap-1.5">
                <Label id="add-gender" optional={t('addStaff.optional')}>{t('addStaff.who.gender')}</Label>
                <Segmented labelId="add-gender" value={form.gender} options={GENDERS.map((g) => ({ value: g, label: t(`addStaff.gender.${g}`) }))} onChange={(g) => set({ gender: g })} />
              </div>
            </div>
            {match && (
              <div role="note" className={cn('flex items-start gap-3 rounded-xl px-4 py-3 text-sm leading-5', SOFT.blue)}>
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
            <RuleHead n={2} id="add-job" done={!!form.job} title={t('addStaff.job.title')} hint={schoolName ? t(`addStaff.job.for.${pron}`, { school: schoolName }) : t(`addStaff.job.forHere.${pron}`)} />
            <JobPicker value={form.job} onChange={(job) => set({ job })} invalid={!!show('job')} describedBy={show('job') ? 'add-job-error' : undefined} />
            {show('job') && <p id="add-job-error" className="text-sm font-semibold text-[rgb(var(--state-danger-fg))]">{show('job')}</p>}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.job.jobTitle')} optionalText={t('addStaff.optional')} helperText={t('addStaff.job.titleHint')} controlId="add-title">
                <Input id="add-title" value={form.title} placeholder={t('addStaff.job.titlePh')} onChange={(e) => set({ title: e.target.value })} />
              </Field>
              <SchoolDateField
                label={t('addStaff.job.starts')}
                id="add-starts"
                required
                value={form.hireDate}
                onChange={(d) => set({ hireDate: d })}
                error={show('hireDate')}
                helpText={form.hireDate ? (inDays > 0 ? t('addStaff.job.inDays', { count: inDays, n: n(inDays) }) : inDays === 0 ? t('addStaff.job.startsToday') : undefined) : undefined}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label id="add-works">{t('addStaff.job.works')}</Label>
              <Segmented labelId="add-works" value={form.employmentType} options={WORKS.map((w) => ({ value: w, label: t(`profile.works.${w}`) }))} onChange={(w) => set({ employmentType: w })} />
            </div>
            {isTeacher && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label id="add-teaches">{t('addStaff.job.teaches')}</Label>
                  <div className="flex flex-wrap gap-2" role="group" aria-labelledby="add-teaches">
                    {subjects.map((s) => (
                      <ChoiceChip key={s.key} role="checkbox" on={form.subjects.includes(s.label)} hue={SUBJECTS[s.key].hue} icon={SUBJECTS[s.key].icon} onClick={() => toggleSubject(s.label)}>{s.label}</ChoiceChip>
                    ))}
                    {custom.map((s) => (
                      <ChoiceChip key={s} role="checkbox" on hue="muted" icon={<b className="text-xs font-bold">{s.charAt(0)}</b>} onClick={() => toggleSubject(s)}>{s}</ChoiceChip>
                    ))}
                    {newSubject === null ? (
                      <button type="button" onClick={() => setNewSubject('')} className={cn('inline-flex h-10 items-center gap-2 rounded-full border border-dashed border-[rgb(var(--border-primary)/0.6)] pl-1 pr-3.5 text-sm text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]', FOCUS)}>
                        <span className={cn('grid h-8 w-8 place-items-center rounded-full', SOFT.muted)} aria-hidden="true"><Plus className="h-4 w-4" /></span>
                        {t('addStaff.job.another')}
                      </button>
                    ) : (
                      <Input
                        autoFocus
                        aria-label={t('addStaff.job.another')}
                        className="h-10 w-48"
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
                <div className="flex flex-col gap-1.5">
                  <Label id="add-rooms">{t('addStaff.job.classrooms')}</Label>
                  <Segmented labelId="add-rooms" value={form.classroomsNow ? 'now' : 'later'} options={[{ value: 'later', label: t(`addStaff.job.later.${pron}`) }, { value: 'now', label: t('addStaff.job.pickNow') }]} onChange={(v) => set({ classroomsNow: v === 'now' })} />
                  <p className="text-xs text-[rgb(var(--text-secondary))]">{t('addStaff.job.classroomsHint')}</p>
                </div>
              </>
            )}
          </section>

          <section className="flex flex-col gap-4" aria-labelledby="add-contact">
            <RuleHead n={3} id="add-contact" done={!!form.email.trim() && !errors.email && phoneOk} title={t('addStaff.contact.title')} hint={t(`addStaff.contact.reach.${pron}`)} />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.contact.mobile')} optionalText="" error={show('phone')} controlId="add-phone">
                <span className="flex items-stretch">
                  {nepal && <span className="grid place-items-center rounded-l-xl border border-r-0 border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 text-sm text-[rgb(var(--text-secondary))]">+977</span>}
                  <Input id="add-phone" type="tel" inputMode="tel" className={cn(nepal && 'rounded-l-none')} value={form.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" aria-invalid={!!show('phone') || undefined} />
                </span>
              </Field>
              <Field label={t('addStaff.contact.email')} optionalText={t('addStaff.contact.emailNeeded')} required error={show('email')} controlId="add-email">
                <Input id="add-email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} onBlur={() => void checkEmail()} autoComplete="email" />
              </Field>
            </div>
            {emailTaken && (
              <InlineAlert variant="warning">
                <span className="flex flex-wrap items-center gap-2">
                  {t('addStaff.contact.duplicate', { name: `${emailTaken.firstName} ${emailTaken.lastSurname}` })}
                  <button type="button" className="font-semibold underline" onClick={() => void navigate({ to: '/staff/$staffId', params: { staffId: emailTaken.staffId } })}>{t('addStaff.contact.openThem')}</button>
                </span>
              </InlineAlert>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {nepal ? (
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
              <Field label={nepal ? t('addStaff.contact.municipality') : t('addStaff.contact.city')} optionalText="" controlId="add-muni">
                <Input id="add-muni" value={form.municipality} onChange={(e) => set({ municipality: e.target.value })} autoComplete="address-level2" />
              </Field>
              <Field label={nepal ? t('addStaff.contact.ward') : t('addStaff.contact.street')} optionalText="" controlId="add-street">
                <Input id="add-street" value={form.street} onChange={(e) => set({ street: e.target.value })} autoComplete="street-address" />
              </Field>
            </div>
            <Field label={t('addStaff.contact.emergency')} optionalText={t('addStaff.optional')} error={show('emergency')} controlId="add-emergency">
              <Input id="add-emergency" value={form.emergency} placeholder={t('addStaff.contact.emergencyPh')} onChange={(e) => set({ emergency: e.target.value })} />
            </Field>
          </section>

          <section className="flex flex-col gap-3" aria-labelledby="add-login">
            <RuleHead n={4} id="add-login" done={form.sendLogin} title={t('addStaff.login.title')} hint={t('addStaff.login.hint')} />
            <Label id="add-send">{t('addStaff.login.send')}</Label>
            <Segmented
              labelId="add-send"
              value={form.sendLogin ? 'now' : 'later'}
              options={[{ value: 'now', label: t('addStaff.login.now') }, { value: 'later', label: t('addStaff.login.later') }]}
              onChange={(v) => set({ sendLogin: v === 'now' })}
            />
            <p className="text-xs text-[rgb(var(--text-secondary))]">
              {form.sendLogin ? t('addStaff.login.goes', { email: form.email.trim() || t('addStaff.rail.theirEmail') }) : t(`addStaff.login.notNow.${pron}`)}
              {signIn && <> {t('addStaff.login.signsInAs', { role: t(`lifecycle.schoolRole.${signIn}`) })}</>}
            </p>
          </section>
        </div>

        <aside className="flex flex-col gap-3 xl:sticky xl:top-4" aria-label={t('addStaff.rail.label')}>
          <h2 className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('addStaff.rail.label')}</h2>
          <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--crayon-teal-soft)/0.35)]">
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
                <span><Chip hue="muted" className="bg-transparent shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]">{t(`profile.works.${form.employmentType}`)}</Chip></span>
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
                {steps.map((s) => <i key={s.key} className={cn('block h-2.5 w-2.5 rounded-full', s.done ? 'bg-[rgb(var(--crayon-teal))]' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold-ink))]')} />)}
              </span>
              <b className="text-xs font-semibold text-[rgb(var(--text-secondary))]">{t('addStaff.rail.count', { n: n(doneCount), of: n(steps.length) })}</b>
            </div>
            <ul className="flex flex-col gap-1 p-2">
              {steps.map((s) => (
                <li key={s.key} className={cn('flex items-start gap-3 rounded-xl px-2.5 py-2', s.todo && SOFT.gold)}>
                  <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full', s.done ? SOFT.teal : s.todo ? 'shadow-[inset_0_0_0_1.5px_currentColor]' : '')} aria-hidden="true">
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
            {t('addStaff.rail.noteA')} <b className="font-semibold text-[rgb(var(--text-primary))]">{t('addStaff.save')}</b>. {t('addStaff.rail.noteB')}
          </p>
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 -mx-6 mt-auto border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary)/0.95)] px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-3">
          <span className="min-w-0 truncate text-sm text-[rgb(var(--text-secondary))]">
            {name && <b className="font-semibold text-[rgb(var(--text-primary))]">{name}</b>}
            {[jobName, startsOn && t('addStaff.dock.starts', { date: startsOn })].filter(Boolean).map((p, i) => <span key={i}> · {p}</span>)}
          </span>
          {tried && Object.keys(errors).length > 0 ? (
            <span className="text-sm font-semibold text-[rgb(var(--state-danger-fg))]" role="status">{t('addStaff.fix', { count: Object.keys(errors).length })}</span>
          ) : (
            name && missing.length > 0 && <Chip hue="gold">{t('addStaff.dock.toFinish', { count: missing.length, n: n(missing.length), what: missingText })}</Chip>
          )}
          <span className="ml-auto flex items-center gap-4">
            <Switch checked={another} onChange={setAnother} label={t('addStaff.dock.another')} size="sm" />
            <button
              type="button"
              onClick={() => void submit()}
              disabled={saving}
              className={cn('inline-flex h-10 items-center rounded-xl bg-[rgb(var(--action-primary-bg))] px-4 text-sm font-semibold text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))] disabled:opacity-60', FOCUS)}
            >
              {form.sendLogin ? t('addStaff.saveSend') : t('addStaff.save')}
            </button>
          </span>
        </div>
      </div>

      {rehire && <EmploymentStatusDialog staff={rehire} initialStatus="active" onClose={() => setRehire(null)} />}
    </div>
  )
}

