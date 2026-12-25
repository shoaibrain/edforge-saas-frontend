/**
 * Step 1: the family, found by the parent's mobile. A number already on a
 * child's record asks whether the new child is their brother or sister; a
 * family is never matched on a surname. A new family is named by its parents.
 */
import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Link2 } from 'lucide-react'
import { Avatar, Button, Checkbox, Input, Segmented } from '@edforge/ui'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { searchFamilies } from '../../../../services/academics.service'
import type { FamilySearchItem } from '../../../../types/wave1'
import { gradeName } from '../../curriculum/labels'
import type { AdmitForm } from './useAdmitDraft'
import { Field, Grid } from './fields'

export const digits = (v: string) => v.replace(/\D/g, '')

export interface PhoneMatch {
  parent: string
  relationship: string
  child: { studentId: string; firstName: string; lastName: string; gradeLevel?: string }
}

function phoneMatch(items: readonly FamilySearchItem[], phone: string): PhoneMatch | null {
  const q = digits(phone)
  for (const item of items) {
    if (!item.matchedOn.includes('guardian_phone')) continue
    const child = item.children.find((c) => c.status !== 'withdrawn') ?? item.children[0]
    const parent = item.guardians.find((g) => digits(g.phone ?? '').endsWith(q.slice(-7))) ?? item.guardians[0]
    if (!child || !parent) continue
    const relationship = parent.students.find((s) => s.studentId === child.studentId)?.relationship ?? 'guardian'
    return { parent: `${parent.firstName} ${parent.lastName}`, relationship, child }
  }
  return null
}

/** The family behind a number, asked once it is long enough to be one. */
export function usePhoneMatch(schoolId: string, phone: string) {
  const [settled, setSettled] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setSettled(digits(phone).length >= 7 ? phone.trim() : ''), 400)
    return () => clearTimeout(id)
  }, [phone])
  const query = useQuery({
    queryKey: ['academics', 'family-by-phone', schoolId, settled],
    queryFn: () => searchFamilies(schoolId, { q: settled, limit: 5 }),
    enabled: !!schoolId && !!settled,
    staleTime: 60 * 1000,
    retry: false,
  })
  const match = settled ? phoneMatch(query.data?.items ?? [], settled) : null
  return { match, asked: !!settled && (query.isSuccess || query.isError), failed: query.isError }
}

export function FamilyStep({ form, match, failed }: { form: AdmitForm; match: PhoneMatch | null; failed: boolean }) {
  const { t } = useAcademicsI18n()
  const { draft, set, unlink, phone, setPhone, linked, setLinked, owner, setOwner } = form
  const first = draft.firstName.trim() || t('school.students.admit.theChild')
  const named = match && linked !== 'different'
  const carried = linked === 'linked' && !!draft.siblingId
  /** A parent who comes with the family is read from their record, not typed over. */
  const fromRecord = (relationship: 'father' | 'mother') => carried && draft.guardians.some((g) => g.fromFamily && g.relationship === relationship)
  return (
    <>
      <Field label={t('school.students.admit.mobile')} htmlFor="admit-mobile" hint={failed ? t('school.students.admit.lookupFailed') : match ? undefined : t('school.students.admit.mobileHint')} error={form.fieldErrors.guardians}>
        <Input id="admit-mobile" type="tel" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => { setPhone(e.target.value); setLinked(null); unlink() }} />
      </Field>

      {named && match && (
        <div className="rounded-[var(--radius-lg)] bg-[rgb(var(--background-tertiary))] p-4" data-admit-match="">
          <div className="flex items-center gap-3">
            <Avatar personKind="staff" name={match.parent} size="md" />
            <div className="min-w-0 flex-1">
              <b className="block text-sm text-[rgb(var(--text-primary))]">{t('school.students.admit.numberIs', { name: match.parent })}</b>
              <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">
                {t('school.students.admit.numberOf', { relationship: t(`school.students.relationship.${match.relationship}`), child: `${match.child.firstName} ${match.child.lastName}`, grade: match.child.gradeLevel ? gradeName(match.child.gradeLevel, t) : '' })}
              </span>
            </div>
          </div>
          {linked === 'linked' ? (
            <p className="mt-3 mb-0 text-phone-footnote font-semibold text-[rgb(var(--text-primary))]">{t('school.students.admit.linked', { child: match.child.firstName })}</p>
          ) : (
            <>
              <p className="mt-3 mb-2 text-phone-footnote text-[rgb(var(--text-primary))]">{t('school.students.admit.sibling', { child: first, sibling: match.child.firstName })}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="gray" onClick={() => { setLinked('linked'); set({ siblingId: match.child.studentId, familyMode: 'join' }) }}>
                  <Link2 className="h-4 w-4" aria-hidden="true" />
                  {t('school.students.admit.link', { child: match.child.firstName })}
                </Button>
                <Button variant="plain" onClick={() => { setLinked('different'); unlink() }}>{t('school.students.admit.different')}</Button>
              </div>
              <p className="mt-2 mb-0 text-phone-caption text-[rgb(var(--text-secondary))]">{t('school.students.admit.linkHint')}</p>
            </>
          )}
        </div>
      )}

      {carried && draft.guardians.some((g) => g.fromFamily) && (
        <CarriedGuardians form={form} />
      )}

      {digits(phone).length >= 7 && (!match || linked !== null) && (
        <Grid>
          <Field label={t('school.students.admit.father')} htmlFor="admit-father" hint={linked === 'linked' && draft.fatherName ? t('school.students.admit.fromRecord', { child: match?.child.firstName ?? '' }) : undefined}>
            <Input id="admit-father" value={draft.fatherName} readOnly={fromRecord('father')} onChange={(e) => set({ fatherName: e.target.value })} />
          </Field>
          <Field label={t('school.students.admit.mother')} htmlFor="admit-mother" hint={linked === 'linked' && draft.motherName ? t('school.students.admit.fromRecord', { child: match?.child.firstName ?? '' }) : undefined}>
            <Input id="admit-mother" value={draft.motherName} readOnly={fromRecord('mother')} onChange={(e) => set({ motherName: e.target.value })} />
          </Field>
          {linked !== 'linked' && draft.fatherName.trim() && draft.motherName.trim() && (
            <Field label={t('school.students.admit.whose')} full>
              <Segmented aria-label={t('school.students.admit.whose')} value={owner} onChange={setOwner} options={[{ value: 'mother', label: t('school.students.relationship.mother') }, { value: 'father', label: t('school.students.relationship.father') }]} className="self-start" />
            </Field>
          )}
        </Grid>
      )}

      {!match && digits(phone).length < 7 && (
        <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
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
        const facts = [t(`school.students.relationship.${g.relationship}`), g.contactRestricted ? null : g.phone, g.canPickup && !g.contactRestricted ? t('school.students.ql.pickup') : t('school.students.admit.noPickup')]
        return (
          <li key={`${g.relationship}:${name}`} className="border-t border-[rgb(var(--separator))] px-4 py-2.5 first:border-t-0">
            <Checkbox
              checked={g.include}
              onChange={(e) => form.setIncluded(i, e.target.checked)}
              label={
                <span className="flex flex-col">
                  <b className="text-sm font-semibold text-[rgb(var(--text-primary))]">{name}</b>
                  <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">{facts.filter(Boolean).join(' · ')}</span>
                  {g.contactRestricted && <span className="text-phone-footnote font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.students.report.contactRestricted')}</span>}
                </span>
              }
            />
          </li>
        )
      })}
    </ul>
  )
}
