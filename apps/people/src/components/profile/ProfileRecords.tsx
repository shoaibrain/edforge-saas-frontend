/**
 * Profile › Records: the personal record (date of birth and the rest of the
 * confidential details), credentials and trainings. Leaders and the person
 * only (D-19); whoever edits staff adds and changes credentials and trainings.
 */
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { Button } from '@edforge/ui'
import { KeyRound } from 'lucide-react'
import { AccessChip } from '../staff/AccessChip'
import { CredentialsSection, TrainingsSection } from '../staff'
import { staffAccessOf } from '../../lib/staff-access'
import { formatEmploymentType } from '../../lib/utils'
import { emergencyContactsOf, jobKey, knownHireDate, maskMobile, staffCode, type PersonRow } from '../../lib/people'
import { FactGroup, LockLine, type Fact } from './FactGroup'

export function ProfileRecords({ row, schoolName, canEdit, onGiveLogin }: { row: PersonRow; schoolName?: string; canEdit: boolean; onGiveLogin?: () => void }) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const n = (v: string | number) => localDigits(v, i18n.language)
  const s = row.staff
  const hired = knownHireDate(s)
  const code = staffCode(s)
  const contacts = emergencyContactsOf(s)
  const facts: Fact[] = [
    { label: t('profile.records.number'), value: code ? <span className="tabular-nums">{n(code)}</span> : t('profile.about.none') },
    { label: t('profile.records.job'), value: [t(jobKey(s.role), { defaultValue: s.role }), s.title].filter(Boolean).join(' · ') },
    ...(s.departmentName ? [{ label: t('profile.records.department'), value: s.departmentName }] : []),
    { label: t('profile.records.works'), value: formatEmploymentType(s.employmentType) },
    ...(hired ? [{ label: t('profile.about.joined'), value: format(hired, 'medium') }] : []),
    ...(schoolName ?? s.primarySchoolName ? [{ label: t('profile.records.school'), value: schoolName ?? s.primarySchoolName }] : []),
    { label: t('profile.about.born'), value: s.birthDate ? format(s.birthDate.slice(0, 10), 'medium') : t('profile.about.none') },
    ...(s.gender ? [{ label: t('profile.records.gender'), value: t(`profile.records.genders.${s.gender}`) }] : []),
    { label: t('profile.about.phone'), value: s.phone ? <span className="tabular-nums">{n(maskMobile(s.phone) ?? s.phone)}</span> : t('profile.about.none') },
    ...(typeof s.yearsOfPriorTeachingExperience === 'number' ? [{ label: t('profile.records.experience'), value: t('profile.records.years', { count: s.yearsOfPriorTeachingExperience, n: n(s.yearsOfPriorTeachingExperience) }) }] : []),
    ...contacts.map((c) => ({ label: t('profile.about.emergency'), value: [c.name, c.relationship, c.phone && n(maskMobile(c.phone) ?? c.phone)].filter(Boolean).join(' · ') })),
  ]
  return (
    <div className="flex flex-col gap-6">
      <FactGroup header={t('profile.records.title')} facts={facts} footer={<LockLine>{t('profile.private', { name: s.firstName || row.name })}</LockLine>} />
      <section aria-label={t('profile.records.login')} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3">
        <span className="min-w-0">
          <span className="block text-sm text-[rgb(var(--text-secondary))]">{t('profile.records.login')}</span>
          <span className="block text-base text-[rgb(var(--text-primary))]">{s.userId ? t('giveLogin.hasLogin') : t('giveLogin.noLogin')}</span>
        </span>
        <span className="flex items-center gap-2">
          <AccessChip status={staffAccessOf(s)} />
          {onGiveLogin && (
            <Button variant="outline" size="sm" onClick={onGiveLogin}>
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              {t('giveLogin.action')}
            </Button>
          )}
        </span>
      </section>
      <CredentialsSection staffId={row.id} canManage={canEdit} />
      <TrainingsSection staffId={row.id} canManage={canEdit} />
    </div>
  )
}
