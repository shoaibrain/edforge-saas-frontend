import { Scale } from 'lucide-react'
import { OptionCardGroup } from '@edforge/ui'
import { useGradingPolicies } from '../../../hooks/useGrades'

export interface ExamPolicyFieldProps {
  schoolId: string
  label: string
  schoolDefaultLabel: string
  schoolDefaultHint: string
  /** The exam's own policy id; null or undefined = the school's default. */
  value: string | null | undefined
  onChange: (id: string | null) => void
  className?: string
}

const DEFAULT_VALUE = ''

export function ExamPolicyField({ schoolId, label, schoolDefaultLabel, schoolDefaultHint, value, onChange, className }: ExamPolicyFieldProps) {
  const { data } = useGradingPolicies(schoolId)
  // The school default is the first pill; listing it again by name would offer the same policy twice (#1246).
  const active = (data ?? []).filter((p) => p.isActive !== false && !p.isDefault)
  return (
    <OptionCardGroup
      shape="pill"
      label={label}
      className={className}
      value={value ?? DEFAULT_VALUE}
      onChange={(v) => onChange(v === DEFAULT_VALUE ? null : v)}
      options={[
        { value: DEFAULT_VALUE, title: schoolDefaultLabel, hint: schoolDefaultHint, icon: Scale, iconHue: 'teal' },
        ...active.map((p) => ({ value: p.policyId, title: p.policyName, icon: Scale, iconHue: 'blue' as const })),
      ]}
    />
  )
}
