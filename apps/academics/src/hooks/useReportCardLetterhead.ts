/** The school's letterhead for a printed report card: the same whoever prints it. */
import { useEffect } from 'react'
import { toast } from 'sonner'
import { useSchoolBranding } from '@edforge/identity-services'
import { useAcademicsI18n } from '../lib/i18n'
import type { ReportCardLetterhead } from '../components/exams/ReportCardPrint'

export function useReportCardLetterhead(schoolId: string, enabled: boolean): ReportCardLetterhead | undefined {
  const { t } = useAcademicsI18n()
  const { data, isError } = useSchoolBranding(enabled ? schoolId : undefined)
  const failed = t('studentRecord.letterheadFailed')
  useEffect(() => {
    if (isError) toast.warning(failed, { id: 'report-card-letterhead' })
  }, [isError, failed])
  const branding = data?.branding
  if (!branding) return undefined
  return {
    name: branding.formalName,
    addressLines: branding.addressLines,
    contact: [branding.phone, branding.email].filter(Boolean).join(' · ') || undefined,
    logoUrl: data?.urls?.logo,
  }
}
