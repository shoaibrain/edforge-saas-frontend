/**
 * Step 2: the child, photo first. The office keeps what papers say: names,
 * birth date, gender, where the child studied and the last grade passed. A
 * possible earlier record is answered here before Admit.
 */
import { Link } from '@tanstack/react-router'
import { Button, DateInput, Input, Segmented, NativeSelect, bsYearsBefore } from '@edforge/ui'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { openDuplicates, type AdmissionDraft } from '../../../../lib/school/admission'
import { ageOn, statusGroup } from '../../../../lib/school/students'
import { gradeName } from '../../curriculum/labels'
import type { AdmitForm } from './useAdmitDraft'
import { Field, Grid } from './fields'

const DOB_YEARS_BACK = 10

export function ChildStep({ form, surnameMissing, today, ageDay, grades, onReEnroll }: { form: AdmitForm; surnameMissing?: boolean; today: string; ageDay: string; grades: readonly string[]; onReEnroll: (studentId: string, name: string) => void }) {
  const { t } = useAcademicsI18n()
  const { draft, set, preferredName, setPreferredName, fieldErrors } = form
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const age = ageOn(draft.dateOfBirth || undefined, ageDay)
  const dup = openDuplicates(form.duplicates, draft)
  const transfer = draft.joinedAs === 'transfer_in'
  return (
    <>
      <Grid>
        <Field label={t('school.students.admit.givenName')} htmlFor="admit-given" error={fieldErrors.firstName}>
          <Input id="admit-given" value={draft.firstName} onChange={(e) => set({ firstName: e.target.value, duplicateReason: null })} />
        </Field>
        <Field label={t('school.students.admit.familyName')} htmlFor="admit-surname" error={fieldErrors.lastName ?? (surnameMissing ? t('school.students.admit.familyNameMissing') : undefined)}>
          <Input id="admit-surname" value={draft.lastName} onChange={(e) => set({ lastName: e.target.value, duplicateReason: null })} />
        </Field>
        <Field label={t('school.students.admit.preferred')} htmlFor="admit-preferred" hint={t('school.students.admit.preferredHint')}>
          <Input id="admit-preferred" value={preferredName} onChange={(e) => setPreferredName(e.target.value)} />
        </Field>
        <Field label={t('school.students.admit.dob')} htmlFor="admit-dob" error={fieldErrors.dateOfBirth} hint={age !== null ? t('school.students.admit.ageAtStart', { count: age }) : undefined}>
          <DateInput id="admit-dob" value={draft.dateOfBirth} onChange={(v) => set({ dateOfBirth: v, duplicateReason: null })} calendarSystem={calendarSystem} max={today} today={today} defaultYear={bsYearsBefore(today, DOB_YEARS_BACK)} />
        </Field>
        <Field label={t('school.students.admit.gender')} error={fieldErrors.gender}>
          <Segmented aria-label={t('school.students.admit.gender')} className="self-start" value={draft.gender || null} onChange={(v) => set({ gender: v })} options={(['male', 'female', 'other'] as const).map((g) => ({ value: g, label: t(`school.students.admit.sex.${g}`) }))} />
        </Field>
        <Field label={t('school.students.admit.stateId')} htmlFor="admit-stateid" hint={t('school.students.admit.stateIdHint')} error={fieldErrors.reportingId}>
          <Input id="admit-stateid" inputMode="numeric" value={draft.reportingId} onChange={(e) => set({ reportingId: e.target.value })} />
        </Field>
        <Field label={t('school.students.admit.joiningAs')}>
          <Segmented aria-label={t('school.students.admit.joiningAs')} className="self-start" value={transfer ? 'transfer_in' : 'new'} onChange={(v) => set({ joinedAs: v as AdmissionDraft['joinedAs'] })} options={[{ value: 'new', label: t('school.students.admit.joinNew') }, { value: 'transfer_in', label: t('school.students.admit.joinTransfer') }]} />
        </Field>
        {transfer && (
          <>
            <Field label={t('school.students.admit.previousSchool')} htmlFor="admit-previous">
              <Input id="admit-previous" value={draft.previousSchool} onChange={(e) => set({ previousSchool: e.target.value })} />
            </Field>
            <Field label={t('school.students.admit.lastGrade')}>
              <NativeSelect value={draft.lastGradePassed} onChange={(v) => set({ lastGradePassed: v ?? '' })} clearable placeholder={t('school.students.admit.choose')} aria-label={t('school.students.admit.lastGrade')} options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))} />
            </Field>
          </>
        )}
      </Grid>

      {(dup.current.length > 0 || dup.left.length > 0) && (
        <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
          <b>{t('school.students.add.dupTitle')}</b>
          {[...dup.current, ...dup.left].map((m) => {
            const left = statusGroup(m.status ?? 'active') === 'left'
            const name = `${m.firstName} ${m.lastName}`
            return (
              <span key={m.studentId} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1">{t(left ? 'school.students.add.dupLeft' : 'school.students.add.dupCurrent', { name, grade: m.currentGradeLevel ? gradeName(m.currentGradeLevel, t) : '—' })}</span>
                {left ? (
                  <Button size="sm" variant="plain" onClick={() => onReEnroll(m.studentId, name)}>{t('school.students.add.reEnroll')}</Button>
                ) : (
                  <Link to="/students/$studentId" params={{ studentId: m.studentId }} search={{ tab: undefined }} className="font-semibold underline">{t('school.students.add.openRecord')}</Link>
                )}
              </span>
            )
          })}
          <span className="flex flex-wrap gap-2">
            {(['twin', 'same_name'] as const).map((r) => (
              <Button key={r} size="sm" variant="plain" onClick={() => set({ duplicateReason: r })}>{t(r === 'twin' ? 'school.students.add.twin' : 'school.students.add.sameName')}</Button>
            ))}
          </span>
        </div>
      )}
    </>
  )
}
