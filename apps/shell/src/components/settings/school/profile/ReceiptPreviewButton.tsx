/**
 * "Receipt preview" (C-04): the sample receipt in a dialog rather than beside
 * the form, drawn from the school's saved branding. Shown only to people who
 * may view the branding; reads nothing the page has not already read.
 */
import { useState } from 'react'
import { ReceiptText } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Modal } from '@edforge/ui'
import { ReceiptPreview } from '@/components/settings/ReceiptPreview'
import { sampleAmount } from '@/lib/settings/sample-amount'
import { useShell } from '@/lib/shell-context'
import type { SchoolRecord } from '@/services/tenant.service'
import { useSchoolBrandingIfAllowed } from './profile-hooks'

export function ReceiptPreviewButton({ school, schoolId, className }: { school: SchoolRecord; schoolId: string; className?: string }) {
  const { t, i18n } = useTranslation('settings')
  const { t: tB } = useTranslation('branding')
  const { resolvedSettings } = useShell()
  const { canView, branding } = useSchoolBrandingIfAllowed(schoolId)
  const [open, setOpen] = useState(false)
  if (!canView || !branding.data) return null
  const b = branding.data.branding
  const colour = b?.colorPalette?.primary
  return (
    <>
      <Button variant="outline" size="sm" className={className} onClick={() => setOpen(true)}>
        <ReceiptText className="h-4 w-4" aria-hidden="true" />
        {t('schoolPages.profile.receipt.open')}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('schoolPages.profile.receipt.title')} description={t('schoolPages.profile.receipt.sub')} size="sm">
        <ReceiptPreview
          name={b?.formalName || school.name}
          tagline={b?.tagline || undefined}
          details={[b?.addressLines?.[0], b?.panNumber ? `${tB('fields.panNumber')} ${b.panNumber}` : ''].filter(Boolean).join(' · ') || undefined}
          logoUrl={branding.data.urls?.logo}
          accent={colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour : undefined}
          amount={sampleAmount(resolvedSettings.currency, resolvedSettings.numberFormat, i18n.language)}
        />
      </Modal>
    </>
  )
}
