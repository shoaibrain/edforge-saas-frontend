/**
 * New agreement · Students and Payer. Students first: picking one looks up
 * their family, offers the siblings at this school, and can link the family
 * and fill the payer from its primary contact. A student already on an
 * agreement in force (or a draft) is flagged before Save.
 */

import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Loader2, Search, Users, X } from 'lucide-react'
import { Avatar, Button, Field, Input, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { useTranslation } from '@edforge/i18n'
import { useSearchStudents, useStudentFamily } from '@edforge/finance-services'
import type { StudentSearchResult } from '@edforge/finance-services'
import {
  MAX_AGREEMENT_STUDENTS,
  MAX_PAYER_NAME_LENGTH,
  MAX_PAYER_PHONE_LENGTH,
  type WizardMember,
  type WizardState,
} from './wizard-types'

/** A student's agreement that would clash with a new one. */
export interface MemberConflict {
  agreementId: string
  title: string
  effectiveTo: string
}

// Not overflow-hidden: the student search's results drop over the section's edge.
export const sectionClass = 'rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]'

export function SectionHead({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-[rgb(var(--border-primary))] px-4 py-3.5 sm:px-5">
      <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-[rgb(var(--action-primary-bg))] text-xs font-bold text-[rgb(var(--action-primary-fg))]" aria-hidden="true">
        {n}
      </span>
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        <p className="text-sm text-[rgb(var(--text-tertiary))]">{hint}</p>
      </div>
    </div>
  )
}

function toMember(student: { studentId: string; fullName?: string; firstName?: string; lastName?: string; studentName?: string; studentNumber?: string; currentGradeLevel?: string; gradeLevel?: string }): WizardMember {
  return {
    studentId: student.studentId,
    studentName: student.fullName || student.studentName || `${student.firstName ?? ''} ${student.lastName ?? ''}`.trim(),
    ...((student.currentGradeLevel ?? student.gradeLevel) && { gradeLevel: student.currentGradeLevel ?? student.gradeLevel }),
    ...(student.studentNumber && { studentNumber: student.studentNumber }),
  }
}

function GradeChip({ grade }: { grade?: string }) {
  const { t } = useTranslation('payments')
  if (!grade) return null
  return (
    <span className="inline-grid h-5 place-items-center rounded-md bg-[rgb(var(--accent-academics)/0.12)] px-2 text-xs font-semibold text-[rgb(var(--accent-academics-text))]">
      {t('studentAccount.page.grade', { grade })}
    </span>
  )
}

export function AgreementStudentsSection({
  schoolId,
  state,
  conflicts,
  showErrors,
  onChange,
}: {
  schoolId: string
  state: WizardState
  /** studentId → the agreement that already covers them. */
  conflicts: Map<string, MemberConflict>
  showErrors: boolean
  onChange: (patch: Partial<WizardState>) => void
}) {
  const { t } = useTranslation('payments')
  const { members } = state
  const [dismissedFamily, setDismissedFamily] = useState<string | null>(null)
  const anchor = members[0]?.studentId ?? null
  const { data: familyData } = useStudentFamily(schoolId, anchor)
  const family = familyData?.family ?? null
  const memberIds = new Set(members.map((m) => m.studentId))
  const siblings = (familyData?.siblings ?? []).filter((s) => !memberIds.has(s.studentId) && (!s.status || s.status === 'active'))
  const linked = !!family && state.familyId === family.id

  // A prefilled family id arrives without the family's name; take it from the lookup.
  useEffect(() => {
    if (linked && family && state.familyName !== family.name) onChange({ familyName: family.name })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked, family?.name])

  const add = (member: WizardMember) => {
    if (memberIds.has(member.studentId) || members.length >= MAX_AGREEMENT_STUDENTS) return
    onChange({ members: [...members, member] })
  }
  const remove = (studentId: string) => {
    const next = members.filter((m) => m.studentId !== studentId)
    onChange({ members: next, ...(next.length === 0 && { familyId: '', familyName: undefined }) })
  }
  const linkFamily = () => {
    if (!family) return
    const contact = family.primaryContact
    onChange({
      familyId: family.id,
      familyName: family.name,
      payerName: state.payerName.trim() ? state.payerName : contact?.name ?? '',
      payerPhone: state.payerPhone.trim() ? state.payerPhone : contact?.phone ?? '',
      payerEmail: state.payerEmail.trim() ? state.payerEmail : contact?.email ?? '',
    })
  }

  return (
    <section className={sectionClass} aria-labelledby="new-agreement-students">
      <SectionHead n={1} title={t('agreement.form.students.title')} hint={t('agreement.form.students.hint', { max: MAX_AGREEMENT_STUDENTS })} />
      <div className="space-y-3 px-4 py-4 sm:px-5">
        <h2 id="new-agreement-students" className="sr-only">{t('agreement.form.students.title')}</h2>
        <StudentSearch schoolId={schoolId} exclude={memberIds} onPick={(s) => add(toMember(s))} disabled={members.length >= MAX_AGREEMENT_STUDENTS} />

        {members.length === 0 ? (
          <p className={cn('rounded-lg border border-dashed border-[rgb(var(--border-primary))] px-3 py-5 text-center text-sm', showErrors ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-tertiary))]')}>
            {t('agreement.form.students.empty')}
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[rgb(var(--border-primary))]">
            <ul>
              {members.map((m, i) => {
                const clash = conflicts.get(m.studentId)
                return (
                  <li key={m.studentId} className={cn(i > 0 && 'border-t border-[rgb(var(--border-primary))]')}>
                    <div className="flex items-center gap-3 px-3 py-2.5">
                      <Avatar name={m.studentName} src={avatarUrl('student', m.studentId)} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{m.studentName}</span>
                          <GradeChip grade={m.gradeLevel} />
                        </div>
                        {m.studentNumber && <div className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{m.studentNumber}</div>}
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(m.studentId)}
                        aria-label={t('agreement.form.students.remove', { name: m.studentName })}
                        className="grid h-9 w-9 place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    {clash && (
                      <p role="alert" className="border-t border-[rgb(var(--state-warning-fg)/0.2)] bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
                        {t('agreement.form.students.clashBefore')}{' '}
                        <Link to="/agreements/$agreementId" params={{ agreementId: clash.agreementId }} className="font-semibold underline">
                          {clash.title}
                        </Link>{' '}
                        {t('agreement.form.students.clashAfter', { date: clash.effectiveTo })}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>

            {family && linked && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--state-success-bg))] px-3 py-2.5 text-sm text-[rgb(var(--state-success-fg))]">
                <Users className="h-4 w-4 flex-none" aria-hidden="true" />
                <span className="min-w-0 flex-1">{t('agreement.form.family.linked', { name: family.name })}</span>
                <button type="button" onClick={() => onChange({ familyId: '', familyName: undefined })} className="font-semibold hover:underline">
                  {t('agreement.form.family.unlink')}
                </button>
              </div>
            )}

            {family && !linked && dismissedFamily !== family.id && (
              <div className="border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--state-info-bg))] px-3 py-3 text-sm">
                <p className="text-[rgb(var(--state-info-fg))]">
                  <b className="font-semibold">{t('agreement.form.family.found', { name: members[0].studentName, family: family.name })}</b>
                  {siblings.length > 0 && ` ${t('agreement.form.family.siblings', { count: siblings.length })}`}
                </p>
                {siblings.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {siblings.map((s) => (
                      <li key={s.studentId} className="flex items-center gap-2.5 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-2.5 py-1.5">
                        <Avatar name={s.studentName} src={avatarUrl('student', s.studentId)} size="xs" />
                        <span className="min-w-0 flex-1 truncate font-medium text-[rgb(var(--text-primary))]">{s.studentName}</span>
                        <GradeChip grade={s.gradeLevel} />
                        <Button type="button" size="sm" onClick={() => add(toMember(s))}>{t('agreement.form.family.add')}</Button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={linkFamily}>{t('agreement.form.family.link')}</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setDismissedFamily(family.id)}>{t('agreement.form.family.notNow')}</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

function StudentSearch({
  schoolId,
  exclude,
  onPick,
  disabled,
}: {
  schoolId: string
  exclude: Set<string>
  onPick: (student: StudentSearchResult) => void
  disabled: boolean
}) {
  const { t } = useTranslation('payments')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const { data, isFetching } = useSearchStudents(schoolId, debounced)
  const results = (data ?? []).filter((s) => !exclude.has(s.studentId))

  return (
    <div ref={boxRef} className="relative">
      <label htmlFor="new-agreement-student-search" className="sr-only">{t('agreement.form.students.search')}</label>
      <div className="relative">
        <Input
          prefix={<Search className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />}
          id="new-agreement-student-search"
          type="search"
          value={search}
          disabled={disabled}
          onChange={(e) => {
            setSearch(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder={t('agreement.form.students.search')}
          autoComplete="off"
        />
        {isFetching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[rgb(var(--text-tertiary))]" aria-hidden="true" />}
      </div>
      {open && debounced.length >= 2 && (
        <ul role="listbox" aria-label={t('agreement.form.students.search')} className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] py-1 shadow-lg">
          {results.length === 0 && !isFetching ? (
            <li className="px-3 py-2.5 text-sm text-[rgb(var(--text-tertiary))]">{t('agreement.form.students.noMatch')}</li>
          ) : (
            results.map((s) => (
              <li key={s.studentId} role="option" aria-selected="false">
                <button
                  type="button"
                  onClick={() => {
                    onPick(s)
                    setSearch('')
                    setDebounced('')
                    setOpen(false)
                  }}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-[rgb(var(--background-tertiary))]"
                >
                  <Avatar name={s.fullName} src={avatarUrl('student', s.studentId)} size="xs" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-[rgb(var(--text-primary))]">{s.fullName || `${s.firstName} ${s.lastName}`}</span>
                    {s.studentNumber && <span className="block font-mono text-xs text-[rgb(var(--text-tertiary))]">{s.studentNumber}</span>}
                  </span>
                  <GradeChip grade={s.currentGradeLevel} />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

export function AgreementPayerSection({
  state,
  showErrors,
  onChange,
}: {
  state: WizardState
  showErrors: boolean
  onChange: (patch: Partial<WizardState>) => void
}) {
  const { t } = useTranslation('payments')
  const nameMissing = showErrors && !state.payerName.trim()
  const emailBad = state.payerEmail.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.payerEmail.trim())
  return (
    <section className={sectionClass}>
      <SectionHead n={2} title={t('agreement.form.payer.title')} hint={t(state.familyId ? 'agreement.form.payer.hintFamily' : 'agreement.form.payer.hint')} />
      <div className="flex flex-wrap gap-3 px-4 py-4 sm:px-5">
        <Field
          className="min-w-0 flex-[2_1_260px]"
          controlId="new-agreement-payer-name"
          label={t('agreement.form.payer.name')}
          error={nameMissing ? t('agreement.wizard.validation.payerRequired') : undefined}
          required
        >
          <Input value={state.payerName} maxLength={MAX_PAYER_NAME_LENGTH} onChange={(e) => onChange({ payerName: e.target.value })} />
        </Field>
        <Field className="min-w-0 flex-[1_1_180px]" controlId="new-agreement-payer-phone" label={t('agreement.form.payer.phone')}>
          <Input type="tel" value={state.payerPhone} maxLength={MAX_PAYER_PHONE_LENGTH} onChange={(e) => onChange({ payerPhone: e.target.value })} />
        </Field>
        <Field
          className="min-w-0 flex-[1_1_220px]"
          controlId="new-agreement-payer-email"
          label={t('agreement.form.payer.email')}
          optionalText={t('agreement.form.optional')}
          error={emailBad ? t('agreement.wizard.validation.payerEmailInvalid') : undefined}
        >
          <Input type="email" value={state.payerEmail} onChange={(e) => onChange({ payerEmail: e.target.value })} />
        </Field>
      </div>
    </section>
  )
}
