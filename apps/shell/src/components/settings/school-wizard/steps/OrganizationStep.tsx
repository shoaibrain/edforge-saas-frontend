/**
 * Step 3: which local education agency (a district, for PABSON) the school
 * belongs to. Optional; the step can be skipped.
 */

import { motion } from 'framer-motion'
import { useTranslation } from '@edforge/i18n'
import type { WizardStepProps } from '@edforge/wizard'
import { AnimatedSelect } from './BasicInfoStep'
import { useLocalEducationAgencies } from '@/hooks/useEducationOrgs'
import { useTenant } from '@/lib/shell-context'
import { orgLabelKeys } from '@/lib/settings/org-labels'

export function OrganizationStep({ data, updateData, clearError }: WizardStepProps) {
  const { t } = useTranslation('settings')
  const { archetype } = useTenant()
  const labels = orgLabelKeys(archetype === 'PABSON')
  const { data: leaList } = useLocalEducationAgencies()
  const leas = leaList?.items || []

  const handleChange = (field: string) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    updateData({ [field]: e.target.value })
    clearError(field)
  }

  const leaOptions = [
    { value: '', label: t(labels.noLocal) },
    ...leas.map((lea) => ({
      value: lea.id,
      label: lea.nameOfInstitution,
    })),
  ]

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <AnimatedSelect
        id="local-education-agency"
        label={t(labels.local)}
        value={(data.localEducationAgencyId as string) || ''}
        onChange={handleChange('localEducationAgencyId')}
        options={leaOptions}
        helpText={t('wizard.organization.help')}
      />
      <p className="pt-4 border-t border-[rgb(var(--border-secondary))] text-xs text-[rgb(var(--text-tertiary))]">
        {t('wizard.organization.principalLater')}
      </p>
    </motion.div>
  )
}
