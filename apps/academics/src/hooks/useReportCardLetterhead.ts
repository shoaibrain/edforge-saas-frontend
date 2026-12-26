/** The school's letterhead for a printed report card, for people who may read its branding. */
import { usePermission } from '@edforge/abac'
import { useSchoolBranding } from '@edforge/identity-services'
import type { ReportCardLetterhead } from '../components/exams/ReportCardPrint'

export function useReportCardLetterhead(schoolId: string, enabled: boolean): ReportCardLetterhead | undefined {
  const canView = usePermission('view', 'branding', schoolId)
  const { data } = useSchoolBranding(enabled && canView ? schoolId : undefined)
  const branding = data?.branding
  if (!branding) return undefined
  return {
    name: branding.formalName,
    addressLines: branding.addressLines,
    contact: [branding.phone, branding.email].filter(Boolean).join(' · ') || undefined,
    logoUrl: data?.urls?.logo,
  }
}
