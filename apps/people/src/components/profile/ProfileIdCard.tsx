/**
 * The staff ID card on the profile, in the school's own brand (SchoolPaper,
 * SP-1..SP-6): role, department and staff number on the front, the emergency
 * contact on the back. Leaders and the person only, as the back is private
 * (D-19). Printing and editing the card belong to Add staff and Edit (P9).
 */
import type { StaffEmergencyContact } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { useSchoolBranding } from '@edforge/identity-services'
import { useApiImage } from '@edforge/api-client/photos'
import { IdCard, brandFromSchool, useIsPhone, type IdCardField } from '@edforge/ui'
import { jobKey, maskMobile, staffCode, type PersonRow } from '../../lib/people'

export function ProfileIdCard({ row, schoolName, emergency }: { row: PersonRow; schoolName?: string; emergency?: StaffEmergencyContact }) {
  const { t, i18n } = useTranslation('people')
  const phone = useIsPhone()
  const s = row.staff
  const branding = useSchoolBranding(s.primarySchoolId).data
  const name = schoolName ?? s.primarySchoolName ?? ''
  const brand = brandFromSchool({ name, logoUrl: branding?.urls?.logo, branding: branding?.branding ?? undefined }, '')
  const photo = useApiImage(s.photoUrl)
  const code = staffCode(s)
  const fields: IdCardField[] = [
    { label: t('profile.idCard.role'), value: t(jobKey(s.role), { defaultValue: s.role }) },
    ...(s.departmentName ? [{ label: t('profile.idCard.department'), value: s.departmentName }] : []),
    ...(code ? [{ label: t('profile.idCard.number'), value: code }] : []),
  ]
  const back: IdCardField[] = emergency ? [{ label: t('profile.contact.emergency'), value: [emergency.name, maskMobile(emergency.phone) ?? emergency.phone].join(' · ') }] : []
  return (
    <section aria-labelledby="profile-id-card" className="flex flex-col gap-2">
      <h2 id="profile-id-card" className="m-0 px-1 text-base font-semibold text-[rgb(var(--text-primary))]">
        {t('profile.idCard.title')}
      </h2>
      <div className="flex flex-wrap items-start gap-4" data-clarity-mask="true">
        <IdCard brand={brand} kind="staff" name={row.name} photoUrl={photo} fields={fields} back={back} side={phone ? 'front' : 'both'} width={phone ? 330 : 360} lang={i18n.language?.startsWith('ne') ? 'ne' : 'en'} />
        <p className="m-0 max-w-sm flex-1 basis-60 text-sm text-[rgb(var(--text-secondary))]">
          {phone ? t('profile.idCard.backNote') : t('profile.idCard.note', { school: name, name: s.firstName || row.name })}
        </p>
      </div>
    </section>
  )
}
