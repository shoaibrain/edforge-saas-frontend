import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import { useChildReach } from '@edforge/finance-services'
import type { PayerContact } from '@edforge/types'

/** The payer's number as a call link, once no brother's or sister's record says "no contact". */
export function PayerPhone({ contact, studentId, className }: { contact: PayerContact; studentId: string; className: string }) {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const may = useChildReach(schoolId, studentId)(contact)
  const word = (key: string, o?: Record<string, unknown>) => t(`accountsList.contact.${key}`, o)
  if (may === 'unknown') return null
  if (may !== 'allowed') return <span className="text-xs text-text-secondary">{word(may === 'restricted' ? 'restricted' : 'askOffice')}</span>
  const tel = contact.phone?.replace(/[^\d+]/g, '')
  if (!contact.phone || !tel) return <span className="text-xs text-text-tertiary">{word('noPhone')}</span>
  return (
    <a href={`tel:${tel}`} onClick={(e) => e.stopPropagation()} className={className} aria-label={word('call', { name: contact.name, phone: contact.phone })}>
      {contact.phone}
    </a>
  )
}
