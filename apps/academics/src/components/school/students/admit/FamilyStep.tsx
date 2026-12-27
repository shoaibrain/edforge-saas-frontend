/**
 * Step 1: the family, found by the parent's mobile. A number already on a
 * child's record asks whether the new child is their brother or sister; a
 * family is never matched on a surname. A new family is named by its parents.
 */
import { Link } from '@tanstack/react-router'
import { Link2 } from 'lucide-react'
import { Avatar, Button, Checkbox, Input, Segmented } from '@edforge/ui'
import { useAcademicsI18n } from '../../../../lib/i18n'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { gradeName } from '../../curriculum/labels'
import type { AdmitForm } from './useAdmitDraft'
import { Field, Grid } from './fields'
import { digits, type PhoneMatch } from './usePhoneMatch'

export function FamilyStep({ form, match, failed, classOf }: { form: AdmitForm; match: PhoneMatch | null; failed: boolean; classOf?: (studentId: string, grade?: string) => SectionResponseDto | undefined }) {
  const { t } = useAcademicsI18n()
  const { draft, set, unlink, phone, typeNumber, linked, setLinked, owner, setOwner } = form
  const first = draft.firstName.trim() || t('school.students.admit.theChild')
  // Opened from a sibling's record, a number that points at another child is not put to the office as a question.
  const named = match && linked !== 'different' && (!form.openedWithSibling || match.child.studentId === draft.siblingId)
  const matchClass = match ? classOf?.(match.child.studentId, match.child.gradeLevel) : undefined
  const siblingName = form.siblingData?.firstName ?? ''
  const carried = linked === 'linked' && !!draft.siblingId && form.parents === 'read'
  /** A new family's parents: the office says who may collect the child. A carried family keeps what its record says. */
  const parentsNamed = linked === 'linked' || form.finishStudent ? [] : (['mother', 'father'] as const).filter((r) => (r === 'mother' ? draft.motherName : draft.fatherName).trim())
  /** A parent who comes with the family is read from their record, not typed over. */
  const fromRecord = (relationship: 'father' | 'mother') => carried && draft.guardians.some((g) => g.fromFamily && g.relationship === relationship)
  return (
    <>
      <Field label={t('school.students.admit.mobile')} htmlFor="admit-mobile" hint={failed ? t('school.students.admit.lookupFailed') : form.withheld(phone) ? t('school.students.admit.numberRestricted') : match ? undefined : t('school.students.admit.mobileHint')} error={form.fieldErrors.guardians}>
        <Input id="admit-mobile" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => typeNumber(e.target.value)} />
      </Field>

      {named && match && (
        <div className="rounded-[var(--radius-lg)] border border-[rgb(var(--separator))] bg-[rgb(var(--background-primary))] p-4" data-admit-match="">
          <div className="flex items-center gap-3">
            <Avatar personKind="staff" name={match.parent} size="md" />
            <div className="min-w-0 flex-1">
              <b className="block text-sm text-[rgb(var(--text-primary))]">{t('school.students.admit.numberIs', { name: match.parent })}</b>
              <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                {t('school.students.admit.numberOf', { relationship: t(`school.students.relationship.${match.relationship}`), child: `${match.child.firstName} ${match.child.lastName}`, grade: match.child.gradeLevel ? [gradeName(match.child.gradeLevel, t), matchClass?.sectionNumber].filter(Boolean).join(' ') : '' })}
              </span>
              {match.restricted && <span className="block text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.students.report.contactRestricted')}</span>}
            </div>
          </div>
          {linked === 'linked' ? (
            form.parents === 'read' && <p className="mt-3 mb-0 text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-primary))]">{t('school.students.admit.linked', { child: match.child.firstName })}</p>
          ) : (
            <>
              <p className="mt-3 mb-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-primary))]">{t('school.students.admit.sibling', { child: first, sibling: match.child.firstName })}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="gray" onClick={() => { setLinked('linked'); set({ siblingId: match.child.studentId, familyMode: 'join', collects: [] }) }}>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  {t('school.students.admit.link', { child: match.child.firstName })}
                </Button>
                <Button variant="plain" onClick={() => { setLinked('different'); unlink() }}>{t('school.students.admit.different')}</Button>
              </div>
              <p className="mt-2 mb-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t('school.students.admit.linkHint')}</p>
            </>
          )}
        </div>
      )}

      {linked === 'linked' && form.parents === 'reading' && (
        <p role="status" className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t('school.students.admit.parentsReading')}</p>
      )}

      {linked === 'linked' && form.parents === 'failed' && (
        <div role="alert" className="flex flex-col gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--state-warning-bg))] p-4 text-phone-footnote leading-4.5 text-[rgb(var(--state-warning-fg))]">
          <span>{t('school.students.admit.parentsFailed')}</span>
          <span className="flex flex-wrap gap-2">
            <Button variant="gray" size="sm" onClick={form.readParentsAgain}>{t('school.students.admit.tryAgain')}</Button>
            <Button variant="plain" size="sm" onClick={() => { setLinked('different'); unlink() }}>{t('school.students.admit.different')}</Button>
          </span>
        </div>
      )}

      {carried && draft.guardians.some((g) => g.fromFamily) && (
        <CarriedGuardians form={form} />
      )}

      {digits(phone).length >= 7 && (!match || linked !== null) && (
        <Grid>
          <Field label={t('school.students.admit.father')} htmlFor="admit-father" hint={linked === 'linked' && draft.fatherName ? t('school.students.admit.fromRecord', { child: siblingName }) : undefined}>
            <Input id="admit-father" value={draft.fatherName} readOnly={fromRecord('father')} onChange={(e) => set({ fatherName: e.target.value })} />
          </Field>
          <Field label={t('school.students.admit.mother')} htmlFor="admit-mother" hint={linked === 'linked' && draft.motherName ? t('school.students.admit.fromRecord', { child: siblingName }) : undefined}>
            <Input id="admit-mother" value={draft.motherName} readOnly={fromRecord('mother')} onChange={(e) => set({ motherName: e.target.value })} />
          </Field>
          {linked !== 'linked' && draft.fatherName.trim() && draft.motherName.trim() && (
            <Field label={t('school.students.admit.whose')} full>
              <Segmented aria-label={t('school.students.admit.whose')} value={owner} onChange={setOwner} options={[{ value: 'mother', label: t('school.students.relationship.mother') }, { value: 'father', label: t('school.students.relationship.father') }]} className="self-start" />
            </Field>
          )}
          {parentsNamed.length > 0 && (
            <Field label={t('school.students.admit.collects', { name: first })} hint={parentsNamed.some((r) => draft.collects.includes(r)) ? undefined : t('school.students.admit.collectsNobody', { name: first })} full>
              <div role="group" aria-label={t('school.students.admit.collects', { name: first })} className="flex flex-wrap gap-x-6 gap-y-1">
                {parentsNamed.map((r) => (
                  <Checkbox
                    key={r}
                    checked={draft.collects.includes(r)}
                    onChange={(e) => set({ collects: e.target.checked ? [...draft.collects, r] : draft.collects.filter((x) => x !== r) })}
                    label={`${(r === 'mother' ? draft.motherName : draft.fatherName).trim()}, ${t(`school.students.relationship.${r}`)}`}
                  />
                ))}
              </div>
            </Field>
          )}
        </Grid>
      )}

      {!match && digits(phone).length < 7 && (
        <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
          {t('school.students.admit.many')}{' '}
          <Link to="/students/import" className="text-[rgb(var(--tint))] underline">{t('school.students.admit.importList')}</Link>
        </p>
      )}
    </>
  )
}

/** Who comes with the family, each with a way to leave them off this child's record. */
function CarriedGuardians({ form }: { form: AdmitForm }) {
  const { t } = useAcademicsI18n()
  return (
    <ul role="list" aria-label={t('school.students.admit.carried')} className="m-0 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-tertiary))] p-0">
      {form.draft.guardians.map((g, i) => {
        if (!g.fromFamily) return null
        const name = `${g.firstName} ${g.lastName}`
        const facts = [t(`school.students.relationship.${g.relationship}`), g.contactRestricted || form.withheld(g.phone) ? null : g.phone, g.canPickup && !g.contactRestricted ? t('school.students.ql.pickup') : t('school.students.admit.noPickup')]
        return (
          <li key={`${g.relationship}:${name}`} className="border-t border-[rgb(var(--separator))] px-4 py-2.5 first:border-t-0">
            <Checkbox
              checked={g.include}
              onChange={(e) => form.setIncluded(i, e.target.checked)}
              label={
                <span className="flex flex-col">
                  <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{name}</b>
                  <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{facts.filter(Boolean).join(' · ')}</span>
                  {g.contactRestricted && <span className="text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.students.report.contactRestricted')}</span>}
                </span>
              }
            />
          </li>
        )
      })}
    </ul>
  )
}
