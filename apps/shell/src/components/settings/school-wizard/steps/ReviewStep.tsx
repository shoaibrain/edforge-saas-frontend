/**
 * Final step: a read-only summary of what will be created.
 */

import { motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, MapPin, Building2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import type { WizardStepProps } from '@edforge/wizard'
import { useLocalEducationAgencies } from '@/hooks/useEducationOrgs'
import { useTenant } from '@/lib/shell-context'
import { orgLabelKeys } from '@/lib/settings/org-labels'
import { getCountryConfig } from '../school-wizard.utils'
import { provinceOfDistrict } from '../school-wizard.schemas'
import {
  addressOptionLabel,
  calendarTypeLabel,
  countryLabel,
  gradeLabel,
  schoolTypeLabel,
} from '../school-wizard.labels'

function SummaryField({ label, value, mono }: { label: string; value?: string; mono?: boolean }) {
  if (!value) return null
  return (
    <div>
      <dt className="text-xs text-[rgb(var(--text-tertiary))] mb-0.5">{label}</dt>
      <dd className={`text-sm text-[rgb(var(--text-primary))] ${mono ? 'font-mono' : ''}`}>
        {value}
      </dd>
    </div>
  )
}

function SummarySection({
  title,
  icon: Icon,
  children,
  isEmpty,
  emptyText,
}: {
  title: string
  icon: React.ElementType
  children: React.ReactNode
  isEmpty?: boolean
  emptyText: string
}) {
  return (
    <div className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] p-4">
      <div className="flex items-center gap-2 mb-3">
        <Icon className="w-4 h-4 text-[rgb(var(--action-secondary-fg))]" />
        <h4 className="text-sm font-medium text-[rgb(var(--text-primary))]">{title}</h4>
      </div>
      {isEmpty ? (
        <p className="text-xs text-[rgb(var(--text-tertiary))] italic">{emptyText}</p>
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3">{children}</dl>
      )}
    </div>
  )
}

export function ReviewStep({ data }: WizardStepProps) {
  const { t } = useTranslation('settings')
  const { archetype } = useTenant()
  const labels = orgLabelKeys(archetype === 'PABSON')
  const { data: leaList } = useLocalEducationAgencies()

  const str = (key: string) => (data[key] as string) || ''
  const country = str('address.country')
  const addressLine = getCountryConfig(country || 'USA')
    .addressFields.filter((f) => f.key !== 'country')
    .map((f) => {
      const value = str(`address.${f.key}`)
      if (!value) return ''
      if (f.key === 'wardNumber') return t('wizard.review.ward', { ward: value })
      return addressOptionLabel(t, f.key, { value, label: value })
    })
    .filter(Boolean)
    .join(', ')

  const district = str('address.district')
  const province = str('address.province')
  const expectedProvince = country === 'NPL' && district ? provinceOfDistrict(district) : undefined
  const provinceMismatch = !!expectedProvince && !!province && expectedProvince !== province

  const leaId = str('localEducationAgencyId')
  const leaName = leaId ? leaList?.items?.find((lea) => lea.id === leaId)?.nameOfInstitution : undefined

  const hasLocation = !!(addressLine || str('phone') || str('email') || str('website') || str('academicCalendarType'))
  const emptyText = t('wizard.review.notProvided')

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex items-center gap-3 p-4 rounded-xl bg-[rgb(var(--action-primary-bg))]/5 border border-[rgb(var(--border-focus)/0.35)]">
        <CheckCircle2 className="w-5 h-5 text-[rgb(var(--action-secondary-fg))] flex-shrink-0" />
        <div>
          <h3 className="text-sm font-medium text-[rgb(var(--text-primary))]">{t('wizard.review.heading')}</h3>
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('wizard.review.lead')}</p>
        </div>
      </div>

      <SummarySection title={t('wizard.steps.basic.title')} icon={Building2} emptyText={emptyText}>
        <SummaryField label={t('wizard.basic.name.label')} value={str('name')} />
        <SummaryField label={t('wizard.basic.shortName.label')} value={str('shortName')} />
        <SummaryField label={t('wizard.basic.schoolCode.label')} value={str('schoolCode')} mono />
        <SummaryField label={t('wizard.basic.governmentId.label')} value={str('emisSchoolCode')} mono />
        <SummaryField label={t('wizard.basic.schoolType.label')} value={str('schoolType') && schoolTypeLabel(t, str('schoolType'))} />
        <SummaryField
          label={t('wizard.basic.grades.label')}
          value={t('wizard.review.gradeRange', {
            first: gradeLabel(t, str('gradeRange.start')),
            last: gradeLabel(t, str('gradeRange.end')),
          })}
        />
        {leaId && <SummaryField label={t(labels.local)} value={leaName ?? '—'} />}
      </SummarySection>

      {provinceMismatch && (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
          {t('wizard.validation.provinceMismatch', { district })}
        </p>
      )}

      <SummarySection title={t('wizard.steps.location.title')} icon={MapPin} isEmpty={!hasLocation} emptyText={emptyText}>
        <SummaryField label={t('wizard.location.addressHeading')} value={addressLine} />
        {addressLine && <SummaryField label={t('wizard.location.address.country')} value={country && countryLabel(t, country)} />}
        <SummaryField label={t('wizard.location.phone')} value={str('phone')} />
        <SummaryField label={t('wizard.location.email')} value={str('email')} />
        <SummaryField label={t('wizard.location.website')} value={str('website')} />
        <SummaryField
          label={t('wizard.location.calendarType.label')}
          value={str('academicCalendarType') && calendarTypeLabel(t, str('academicCalendarType'))}
        />
      </SummarySection>
    </motion.div>
  )
}
