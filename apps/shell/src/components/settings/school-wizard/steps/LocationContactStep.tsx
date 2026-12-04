/**
 * Step 2: address, contact details and how the school year is split.
 * The address fields follow the country picked here. Time zone, language and
 * calendar are not asked: they belong to the organization's workspace.
 */

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Phone, Mail, Globe } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import type { WizardStepProps } from '@edforge/wizard'
import { AnimatedInput, AnimatedSelect } from './BasicInfoStep'
import { getCountryConfig } from '../school-wizard.utils'
import { provinceOfDistrict } from '../school-wizard.schemas'
import { addressFieldLabel, addressOptionLabel, calendarTypeOptions, countryOptions } from '../school-wizard.labels'

export function LocationContactStep({ data, updateData, errors, clearError }: WizardStepProps) {
  const { t } = useTranslation('settings')

  const handleChange = (field: string) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    updateData({ [field]: e.target.value })
    clearError(field)
  }

  const country = (data['address.country'] as string) || 'USA'
  const countryConfig = useMemo(() => getCountryConfig(country), [country])
  const countries = useMemo(() => countryOptions(t), [t])
  const calendarTypes = useMemo(() => calendarTypeOptions(t), [t])

  // A district is in one province, so picking it fills the province.
  const handleDistrict = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const province = country === 'NPL' ? provinceOfDistrict(e.target.value) : undefined
    updateData({ 'address.district': e.target.value, ...(province ? { 'address.province': province } : {}) })
    clearError('address.district')
    if (province) clearError('address.province')
  }

  const renderAddressFields = () =>
    countryConfig.addressFields
      .filter((f) => f.key !== 'country')
      .map((field) => {
        const key = `address.${field.key}`
        const label = addressFieldLabel(t, field.key, field.label)
        if (field.type === 'select' && field.options) {
          const options = field.options.map((o) => ({ value: o.value, label: addressOptionLabel(t, field.key, o) }))
          if (field.key === 'district') options.sort((a, b) => a.label.localeCompare(b.label))
          return (
            <AnimatedSelect
              key={field.key}
              id={`address-${field.key}`}
              label={label}
              value={(data[key] as string) || ''}
              onChange={field.key === 'district' ? handleDistrict : handleChange(key)}
              options={[{ value: '', label: t('wizard.location.choose') }, ...options]}
              error={errors[key]}
            />
          )
        }
        return (
          <AnimatedInput
            key={field.key}
            id={`address-${field.key}`}
            label={label}
            maxLength={field.maxLength}
            value={(data[key] as string) || ''}
            onChange={handleChange(key)}
            error={errors[key]}
            helpText={field.required ? undefined : t('wizard.optional')}
          />
        )
      })

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="space-y-4">
        <AnimatedSelect
          id="address-country"
          label={t('wizard.location.address.country')}
          value={country}
          onChange={handleChange('address.country')}
          options={countries}
        />
      </div>

      <div className="space-y-4">
        <p className="text-xs text-[rgb(var(--text-tertiary))] uppercase tracking-wider font-medium">
          {t('wizard.location.addressHeading')}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderAddressFields()}
        </div>
      </div>

      <div className="pt-4 border-t border-[rgb(var(--border-secondary))]">
        <p className="text-xs text-[rgb(var(--text-tertiary))] uppercase tracking-wider font-medium mb-4">
          {t('wizard.location.contactHeading')}
        </p>
        <div className="space-y-4">
          <AnimatedInput
            id="school-phone"
            label={t('wizard.location.phone')}
            type="tel"
            placeholder={countryConfig.phonePrefix ? t('wizard.location.phonePlaceholder', { prefix: countryConfig.phonePrefix }) : undefined}
            autoComplete="tel"
            icon={<Phone className="w-4 h-4" />}
            value={(data.phone as string) || ''}
            onChange={handleChange('phone')}
            error={errors.phone}
          />
          <AnimatedInput
            id="school-email"
            label={t('wizard.location.email')}
            type="email"
            placeholder={t('wizard.location.emailPlaceholder')}
            autoComplete="email"
            icon={<Mail className="w-4 h-4" />}
            value={(data.email as string) || ''}
            onChange={handleChange('email')}
            error={errors.email}
          />
          <AnimatedInput
            id="school-website"
            label={t('wizard.location.website')}
            type="url"
            placeholder={t('wizard.location.websitePlaceholder')}
            autoComplete="url"
            icon={<Globe className="w-4 h-4" />}
            value={(data.website as string) || ''}
            onChange={handleChange('website')}
            error={errors.website}
          />
        </div>
      </div>

      <div className="pt-4 border-t border-[rgb(var(--border-secondary))]">
        <p className="text-xs text-[rgb(var(--text-tertiary))] uppercase tracking-wider font-medium mb-4">
          {t('wizard.location.yearHeading')}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <AnimatedSelect
            id="academic-calendar-type"
            label={t('wizard.location.calendarType.label')}
            value={(data.academicCalendarType as string) || 'semester'}
            onChange={handleChange('academicCalendarType')}
            options={calendarTypes}
            helpText={t('wizard.location.calendarType.help')}
          />
        </div>
        <p className="mt-3 text-xs text-[rgb(var(--text-tertiary))]">{t('wizard.location.workspaceNote')}</p>
      </div>
    </motion.div>
  )
}
