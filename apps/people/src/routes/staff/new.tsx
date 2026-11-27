/**
 * People › Add staff (/people/staff/new): one task page, not a wizard.
 * Who → Job → Contact → Login on the left; "What gets made" on the right
 * (the staff card, what will be ready on day one, the email they'll get);
 * a dock with Cancel and the button that names what happens.
 *
 * Classrooms always come later, from the profile. The sign-in role follows
 * the job on the server; another one is given afterwards. A login is sent
 * now or not at all; there is no scheduled invite.
 */
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Check, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { useIsTenantAdmin } from '@edforge/abac'
import { Avatar, Button, InlineAlert, cn } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../stores/app.store'
import { staffService } from '../../services/staff.service'
import { parseApiError } from '../../services/people.service'
import { staffKeys } from '../../hooks/useStaff'
import {
  addStaffErrors,
  emptyAddStaffForm,
  jobKey,
  pronounsOf,
  staffIdFor,
  suggestedSignInRole,
  teaches,
  toCreateStaff,
  type AddStaffField,
  type AddStaffForm,
  type EmploymentType,
  type Gender,
} from '../../lib/people'
import { JobPicker } from '../../components/add-staff/JobPicker'
import { Segmented } from '../../components/people-ui/choices'
import { SchoolDateField } from '../../components/staff/wizard/steps/shared'

const GENDERS: Gender[] = ['female', 'male', 'non_binary', 'prefer_not_to_say']
const WORKS: EmploymentType[] = ['full_time', 'part_time', 'contract', 'temporary', 'volunteer']

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5" aria-labelledby={`add-step-${n}`}>
      <div className="flex items-baseline gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[rgb(var(--area-people-soft))] text-sm font-bold text-[rgb(var(--area-people-ink))]" aria-hidden="true">{n}</span>
        <div>
          <h2 id={`add-step-${n}`} className="text-base font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
          {hint && <p className="text-sm text-[rgb(var(--text-secondary))]">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

export default function StaffNewPage() {
  const { t } = useTranslation('people')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const { today } = useSchoolDate()
  const [form, setForm] = useState<AddStaffForm>(() => emptyAddStaffForm(today))
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [duplicate, setDuplicate] = useState<StaffResponseDto | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const errors = useMemo(() => addStaffErrors(form), [form])
  const show = (field: AddStaffField) => (tried && errors[field] ? t(`addStaff.error.${errors[field]}`) : undefined)
  const set = (patch: Partial<AddStaffForm>) =>
    setForm((prev) => {
      const next = { ...prev, ...patch }
      if (!next.idTouched && ('firstName' in patch || 'lastSurname' in patch)) {
        const initials = staffIdFor(next.firstName, next.lastSurname, '0000').slice(0, -4)
        next.staffUniqueId = initials ? (prev.staffUniqueId.startsWith(initials) && prev.staffUniqueId.length === initials.length + 4 ? prev.staffUniqueId : staffIdFor(next.firstName, next.lastSurname)) : ''
      }
      return next
    })
  const pron = pronounsOf(form.gender)
  const name = [form.firstName.trim(), form.lastSurname.trim()].filter(Boolean).join(' ')
  const signIn = form.job ? suggestedSignInRole(form.job) : undefined

  const checkDuplicate = async () => {
    const email = form.email.trim()
    if (!email || errors.email) return setDuplicate(null)
    try {
      setDuplicate(await staffService.getStaffByEmail(email))
    } catch {
      setDuplicate(null)
    }
  }

  const submit = async () => {
    setTried(true)
    setServerError(null)
    if (!schoolId || Object.keys(errors).length > 0) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    setSaving(true)
    try {
      const dto = toCreateStaff(form, schoolId)
      const created = form.sendLogin ? await staffService.createStaffWithUser(dto as never) : await staffService.createStaff(dto as never)
      const staffId = (created as { staff?: { staffId: string }; staffId?: string }).staff?.staffId ?? (created as { staffId: string }).staffId
      void qc.invalidateQueries({ queryKey: staffKeys.all })
      toast.success(form.sendLogin ? t('addStaff.done.withLogin', { name, email: form.email.trim() }) : t('addStaff.done.plain', { name }))
      void navigate({ to: '/staff/$staffId', params: { staffId } })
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

  const ready: Array<{ key: string; done: boolean | null; text: string }> = [
    { key: 'record', done: !!(form.phone && form.birthDate), text: form.phone && form.birthDate ? t('addStaff.rail.record') : t('addStaff.rail.recordMissing') },
    { key: 'job', done: !!form.job, text: form.job ? t('addStaff.rail.job', { job: t(jobKey(form.job)) }) : t('addStaff.rail.jobMissing') },
    { key: 'login', done: form.sendLogin, text: form.sendLogin ? t('addStaff.rail.login') : t(`addStaff.rail.loginLater.${pron}`) },
    ...(form.job && teaches(form.job) ? [{ key: 'classrooms', done: null, text: t(`addStaff.rail.classrooms.${pron}`) }] : []),
  ]

  return (
    <div className="flex flex-col gap-5 p-6 pb-28">
      <header className="flex flex-col gap-1 rounded-2xl bg-[rgb(var(--area-people-soft)/0.45)] px-6 py-5">
        <button type="button" onClick={() => void navigate({ to: '/staff' })} className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('profile.backToStaff')}
        </button>
        <h1 className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{t('addStaff.title')}</h1>
      </header>

      {serverError && <InlineAlert variant="danger">{serverError}</InlineAlert>}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex flex-col gap-4">
          <Section n={1} title={t('addStaff.who.title')}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.who.first')} required error={show('firstName')} controlId="add-first">
                <Input id="add-first" value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} autoComplete="given-name" />
              </Field>
              <Field label={t('addStaff.who.last')} required error={show('lastSurname')} controlId="add-last">
                <Input id="add-last" value={form.lastSurname} onChange={(e) => set({ lastSurname: e.target.value })} autoComplete="family-name" />
              </Field>
              <div className="flex flex-col gap-1.5">
                <span id="add-gender" className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('addStaff.who.gender')}</span>
                <Segmented labelId="add-gender" value={form.gender} options={GENDERS.map((g) => ({ value: g, label: t(`addStaff.gender.${g}`) }))} onChange={(g) => set({ gender: g })} />
              </div>
              <SchoolDateField label={t('addStaff.who.born')} id="add-born" value={form.birthDate ?? ''} onChange={(d) => set({ birthDate: d })} />
              <Field label={t('addStaff.who.staffId')} required error={show('staffUniqueId')} helperText={t('addStaff.who.staffIdHint')} controlId="add-id">
                <Input id="add-id" value={form.staffUniqueId} onChange={(e) => set({ staffUniqueId: e.target.value.toUpperCase(), idTouched: true })} className="font-mono" />
              </Field>
            </div>
          </Section>

          <Section n={2} title={t('addStaff.job.title')} hint={t('addStaff.job.hint')}>
            <JobPicker value={form.job} onChange={(job) => set({ job })} invalid={!!show('job')} describedBy={show('job') ? 'add-job-error' : undefined} />
            {show('job') && <p id="add-job-error" className="text-sm font-semibold text-[rgb(var(--state-danger-fg))]">{show('job')}</p>}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.job.jobTitle')} optionalText={t('addStaff.optional')} controlId="add-title">
                <Input id="add-title" value={form.title} placeholder={t(`addStaff.job.placeholder.${form.job ?? 'none'}`, { defaultValue: t('addStaff.job.placeholder.none') })} onChange={(e) => set({ title: e.target.value })} />
              </Field>
              <SchoolDateField label={t('addStaff.job.starts')} id="add-starts" required value={form.hireDate} onChange={(d) => set({ hireDate: d })} error={show('hireDate')} />
              <div className="flex flex-col gap-1.5 md:col-span-2">
                <span id="add-works" className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('addStaff.job.works')}</span>
                <Segmented labelId="add-works" value={form.employmentType} options={WORKS.map((w) => ({ value: w, label: t(`profile.works.${w}`) }))} onChange={(w) => set({ employmentType: w })} />
              </div>
            </div>
            {form.job && teaches(form.job) && <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{t(`addStaff.job.classroomsLater.${pron}`)}</p>}
          </Section>

          <Section n={3} title={t('addStaff.contact.title')}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label={t('addStaff.contact.email')} required error={show('email')} helperText={t('addStaff.contact.emailHint')} controlId="add-email">
                <Input id="add-email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} onBlur={() => void checkDuplicate()} autoComplete="email" />
              </Field>
              <Field label={t('addStaff.contact.phone')} optionalText={t('addStaff.optional')} error={show('phone')} controlId="add-phone">
                <Input id="add-phone" type="tel" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" />
              </Field>
            </div>
            {duplicate && (
              <InlineAlert variant="warning">
                <span className="flex flex-wrap items-center gap-2">
                  {t('addStaff.contact.duplicate', { name: `${duplicate.firstName} ${duplicate.lastSurname}` })}
                  <button type="button" className="font-semibold underline" onClick={() => void navigate({ to: '/staff/$staffId', params: { staffId: duplicate.staffId } })}>{t('addStaff.contact.openThem')}</button>
                </span>
              </InlineAlert>
            )}
            <fieldset className="flex flex-col gap-3 rounded-xl bg-[rgb(var(--background-primary))] p-4">
              <legend className="sr-only">{t('addStaff.contact.emergency')}</legend>
              <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('addStaff.contact.emergency')} <span className="font-normal text-[rgb(var(--text-tertiary))]">{t('addStaff.optional')}</span></span>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <Field label={t('addStaff.contact.eName')} error={show('emergency')} optionalText="" controlId="add-ename">
                  <Input id="add-ename" value={form.emergencyName} onChange={(e) => set({ emergencyName: e.target.value })} />
                </Field>
                <Field label={t('addStaff.contact.eRelation')} optionalText="" controlId="add-erel">
                  <Input id="add-erel" value={form.emergencyRelation} placeholder={t('addStaff.contact.eRelationPh')} onChange={(e) => set({ emergencyRelation: e.target.value })} />
                </Field>
                <Field label={t('addStaff.contact.ePhone')} optionalText="" controlId="add-ephone">
                  <Input id="add-ephone" type="tel" value={form.emergencyPhone} onChange={(e) => set({ emergencyPhone: e.target.value })} />
                </Field>
              </div>
            </fieldset>
          </Section>

          <Section n={4} title={t('addStaff.login.title')} hint={t('addStaff.login.hint')}>
            <Segmented
              label={t('addStaff.login.title')}
              value={form.sendLogin ? 'now' : 'later'}
              options={[{ value: 'now', label: t('addStaff.login.now') }, { value: 'later', label: t('addStaff.login.later') }]}
              onChange={(v) => set({ sendLogin: v === 'now' })}
            />
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {signIn ? t('addStaff.login.signsInAs', { role: t(`lifecycle.schoolRole.${signIn}`) }) : t('addStaff.login.pickJobFirst')}
            </p>
          </Section>
        </div>

        <aside className="flex flex-col gap-4 xl:sticky xl:top-4" aria-label={t('addStaff.rail.label')}>
          <div className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('addStaff.rail.card')}</h2>
            <div className="flex items-center gap-3">
              <Avatar name={name || '?'} size="lg" />
              <div className="min-w-0">
                <b className="block truncate text-base text-[rgb(var(--text-primary))]">{name || t('addStaff.rail.noName')}</b>
                <span className="block truncate text-sm text-[rgb(var(--text-secondary))]">{[form.job ? t(jobKey(form.job)) : '', form.title].filter(Boolean).join(' · ') || t('addStaff.rail.noJob')}</span>
                <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{form.staffUniqueId || '—'}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('addStaff.rail.dayOne')}</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {ready.map((r) => (
                <li key={r.key} className="flex items-start gap-2">
                  <span className={cn('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full', r.done ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : r.done === null ? 'bg-[rgb(var(--background-tertiary))]' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold-ink))]')} aria-hidden="true">
                    {r.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span className={r.done === false ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]'}>{r.text}</span>
                </li>
              ))}
            </ul>
          </div>
          {form.sendLogin && (
            <div className="flex flex-col gap-1.5 rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.6)] bg-[rgb(var(--background-primary))] p-5 text-sm">
              <span className="flex items-center gap-2 font-semibold text-[rgb(var(--text-primary))]"><Mail className="h-4 w-4" aria-hidden="true" />{t(`addStaff.rail.email.${pron}`)}</span>
              <span className="text-[rgb(var(--text-primary))]">{t('addStaff.rail.subject')}</span>
              <span className="text-[rgb(var(--text-secondary))]">{t('addStaff.rail.link', { email: form.email.trim() || t('addStaff.rail.theirEmail') })}</span>
            </div>
          )}
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary)/0.95)] px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-screen-2xl items-center justify-end gap-3">
          {tried && Object.keys(errors).length > 0 && <span className="mr-auto text-sm font-semibold text-[rgb(var(--state-danger-fg))]" role="status">{t('addStaff.fix', { count: Object.keys(errors).length })}</span>}
          <Button variant="outline" onClick={() => void navigate({ to: '/staff' })}>{t('addStaff.cancel')}</Button>
          <Button onClick={() => void submit()} isLoading={saving}>{form.sendLogin ? t('addStaff.saveSend') : t('addStaff.save')}</Button>
        </div>
      </div>
    </div>
  )
}
