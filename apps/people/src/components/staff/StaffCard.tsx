/**
 * The staff ID card on the profile's Details page (design 2.0.4): front and
 * back side by side on a wide screen, the front alone on a phone. It is drawn
 * from the school's own record; no read says how long a card is valid, so no
 * date is printed.
 */
import { useId } from 'react'
import { useTranslation } from '@edforge/i18n'
import { IdCard, PAPER, brandFromSchool, useBreakpoint } from '@edforge/ui'
import type { SchoolCard } from '../../hooks/useStaffProfile'

export interface StaffCardProps {
  school: SchoolCard
  name: string
  photoUrl?: string | null
  role: string
  department?: string
  staffNo?: string
  /** "Christian Anderson · (970) •••-0130" */
  emergency?: string
  footer: string
}

export function StaffCard({ school, name, photoUrl, role, department, staffNo, emergency, footer }: StaffCardProps) {
  const { t } = useTranslation('people')
  const id = useId()
  const size = useBreakpoint()
  const { street1, city, state } = school.address ?? {}
  const line = [[street1, city, state].filter(Boolean).join(', '), school.phone].filter(Boolean).join(' · ')
  const brand = brandFromSchool(school, PAPER.ink, school.branding?.addressLines?.length ? {} : { address: line ? { en: line } : undefined })
  const fields = [
    { label: t('staffProfile.details.role'), value: role },
    ...(department ? [{ label: t('staffProfile.details.department'), value: department }] : []),
    ...(staffNo ? [{ label: t('staffProfile.card.staffNo'), value: staffNo }] : []),
  ]
  return (
    <section aria-labelledby={id} className="mb-6 min-w-0">
      <h2 id={id} className="mx-4 mb-1.5 mt-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">
        {t('staffProfile.card.heading')}
      </h2>
      <IdCard
        brand={brand}
        kind="staff"
        name={name}
        photoUrl={photoUrl}
        blankPhoto
        // The kit's signature line takes the drawing's 22 px line, which the app's page does not hand down.
        className="[&_.sp-sign]:leading-5.5"
        fields={fields}
        back={emergency ? [{ label: t('staffProfile.contact.emergency'), value: emergency }] : []}
        side={size === 'phone' ? 'front' : 'both'}
        width={size === 'phone' ? 330 : size === 'tablet' ? 300 : 360}
      />
      <p className="mx-4 mb-0 mt-1.5 text-xs leading-4 text-text-tertiary">{footer}</p>
    </section>
  )
}
