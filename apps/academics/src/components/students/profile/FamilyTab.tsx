/**
 * FamilyTab Component
 *
 * Displays guardians and emergency contacts in a clean layout.
 * No card wrappers — uses sections with subtle separators. Each guardian
 * shows whether their portal account is linked (the server's `linkStatus`),
 * with one action that links or repairs it.
 */

import { useContext, useState } from 'react'
import {
  Users,
  Phone,
  Mail,
  Shield,
  UserCheck,
  KeyRound,
  AlertTriangle,
  Plus,
  ChevronDown,
  ChevronUp,
  Briefcase,
  Loader2,
} from 'lucide-react'
import { ABACContext } from '@edforge/abac'
import { Button, ConfirmSheet, PresenceDot, presenceBandOf, type PresenceSummaryItem, Avatar } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { usePresenceSummary } from '../../../hooks/usePresenceSummary'
import { FamilyGroupPanel } from './FamilyGroupPanel'
import { GuardianContactMarker } from './GuardianContactMarker'
import { callablePhone } from '../../../lib/school/students'
import { useGuardianReach, type GuardianReach as Reach } from '../../../hooks/useGuardianReach'
import { GuardianLinkBadge } from './GuardianLinkBadge'

// ============================================================================
// TYPES
// ============================================================================

export interface FamilyTabProps {
  student: StudentProfileResponseDto
  /** Active school context — threads the family-group panel's schoolId-scoped mutations. */
  schoolId?: string
  onAddGuardian?: () => void
  onEditGuardian?: (guardianId: string) => void
  /** Link the guardian's portal account, or repair a missing or failed link. */
  onRepairLink?: (guardian: NonNullable<StudentProfileResponseDto['guardians']>[number]) => void
  /** The guardian whose link is being repaired. */
  repairingId?: string | null
  canEdit?: boolean
}

type Guardian = NonNullable<StudentProfileResponseDto['guardians']>[number]
type EmergencyContact = NonNullable<StudentProfileResponseDto['emergencyContacts']>[number]

export function groupGuardianRows(guardians: Guardian[]): { guardian: Guardian; relationships: string[] }[] {
  const groups = new Map<string, { guardian: Guardian; relationships: string[] }>()
  for (const g of guardians) {
    const person = personKey(g)
    const key = g.guardianId || person
    const existing = groups.get(key) ?? [...groups.values()].find((e) => personKey(e.guardian) === person)
    if (!existing) {
      groups.set(key, { guardian: g, relationships: g.relationship ? [g.relationship] : [] })
      continue
    }
    if (g.relationship && !existing.relationships.includes(g.relationship)) existing.relationships.push(g.relationship)
    if (g.isPrimary) existing.guardian = { ...existing.guardian, isPrimary: true }
    if (g.contactRestricted) existing.guardian = { ...existing.guardian, contactRestricted: true }
  }
  return [...groups.values()]
}

function personKey(g: Guardian): string {
  return g.email?.trim().toLowerCase() || g.phone?.replace(/\s+/g, '') || `${g.firstName} ${g.lastName}`.trim().toLowerCase()
}

// ============================================================================
// GUARDIAN ROW
// ============================================================================

function whatsappHref(phone: string, text: string): string {
  const digits = phone.replace(/[^0-9]/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function GuardianRow({
  guardian,
  relationships,
  presence,
  studentName,
  onEdit,
  onRepairLink,
  repairing,
  canEdit,
  may,
  familyReader,
}: {
  may: Reach
  familyReader: boolean
  guardian: Guardian
  relationships: string[]
  presence?: PresenceSummaryItem
  studentName?: string
  onEdit?: () => void
  onRepairLink?: () => void
  repairing?: boolean
  canEdit?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const { t } = useTranslation('academics')

  // Backend uses "guardian", i18n uses "legalGuardian"
  const relationshipLabel = relationships
    .map((r) => t(`relationships.${r === 'guardian' ? 'legalGuardian' : r}`, { defaultValue: r }))
    .join(' · ')
  const status = guardian.linkStatus
  // Linked and invited guardians need nothing; without an email there is nothing to link from.
  const canRepair = canEdit && !!onRepairLink && !!guardian.guardianId && !!guardian.email && status !== 'linked' && status !== 'invited'
  const coarseBand = presence ? presenceBandOf(presence) : null
  const guardianName = `${guardian.firstName} ${guardian.lastName}`.trim()
  // A contact-restricted guardian is a name and the mark: no link, and no number a phone would turn into one.
  const shown = may === 'allowed' ? guardian : undefined
  const callPhone = callablePhone(shown)

  return (
    <div className="py-4 first:pt-0 last:pb-0 border-b border-border-tertiary last:border-0">
      <div className="flex items-start justify-between gap-4">
        {/* Left: Avatar + Name + relationship */}
        <div className="flex flex-1 min-w-0 items-start gap-3">
          <Avatar personKind="staff" personId={guardian.guardianId} name={`${guardian.firstName} ${guardian.lastName}`} size="sm" />
          <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-text-primary">
              {guardian.firstName} {guardian.lastName}
            </p>
            {guardian.isPrimary && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--action-secondary-fg))] rounded-full">
                <Shield className="w-3 h-3" />
                {t('guardian.primary')}
              </span>
            )}
          </div>
          <p className="text-sm text-text-secondary mt-0.5">
            {relationshipLabel}
          </p>

          {/* Permission tags + coarse-only presence */}
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {status && <GuardianLinkBadge status={status} failureCode={guardian.linkFailureCode} />}
            {coarseBand && <PresenceDot online={false} label={t(`guardianPresence.${coarseBand}`)} />}
            {callPhone && coarseBand === 'never' && (
              <a
                href={whatsappHref(
                  callPhone,
                  t('guardianPresence.whatsappMessage', { name: guardianName, student: studentName ?? '' }),
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-[rgb(var(--action-secondary-fg))] underline-offset-4 hover:underline"
              >
                {t('guardianPresence.sendOnWhatsApp')}
              </a>
            )}
            {canRepair && (
              <Button variant="outline" size="sm" onClick={onRepairLink} disabled={repairing}>
                {repairing ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <KeyRound className="w-3.5 h-3.5 mr-1" />}
                {t(status === 'failed' ? 'guardian.repair.retry' : status === 'missing' ? 'guardian.repair.repair' : 'guardian.repair.give')}
              </Button>
            )}
            {guardian.canPickup && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))] rounded-full">
                <UserCheck className="w-3 h-3" />
                {t('guardian.pickupAuth')}
              </span>
            )}
            <GuardianContactMarker
              // A parent or student is not told of a mark behind details that were held back from them.
              guardian={familyReader && !guardian.phone && !guardian.email && !guardian.alternatePhone && guardian.contactRestricted ? { contactMasked: true } : may === 'restricted' ? { ...guardian, contactRestricted: true } : guardian}
            />
            {may === 'unchecked' && <span className="text-xs text-text-secondary">{t('guardian.askOffice')}</span>}
          </div>
          </div>
        </div>

        {/* Right: Quick contact + expand */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {callPhone && (
            <a
              href={`tel:${callPhone}`}
              className="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-secondary rounded-lg transition-colors"
              title={callPhone}
            >
              <Phone className="w-4 h-4" />
            </a>
          )}
          {shown?.email && (
            <a
              href={`mailto:${shown.email}`}
              className="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-secondary rounded-lg transition-colors"
              title={shown.email}
            >
              <Mail className="w-4 h-4" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-secondary rounded-lg transition-colors"
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="mt-3 ml-0 pl-0 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
          {shown?.phone && (
            <div>
              <span className="text-xs text-text-tertiary">{t('fields.phone')}</span>
              <p className="text-text-primary mt-0.5">
                {shown.phone}
                {shown.phoneType && (
                  <span className="text-text-tertiary capitalize ml-1">({shown.phoneType})</span>
                )}
              </p>
            </div>
          )}
          {shown?.alternatePhone && (
            <div>
              <span className="text-xs text-text-tertiary">{t('fields.altPhone')}</span>
              <p className="text-text-primary mt-0.5">{shown.alternatePhone}</p>
            </div>
          )}
          {shown?.email && (
            <div>
              <span className="text-xs text-text-tertiary">{t('fields.email')}</span>
              <p className="text-text-primary mt-0.5 truncate">{shown.email}</p>
            </div>
          )}
          {(guardian.occupation || guardian.employer) && (
            <div>
              <span className="text-xs text-text-tertiary">{t('fields.occupation')}</span>
              <p className="text-text-primary mt-0.5 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-text-tertiary" />
                {guardian.occupation}
                {guardian.employer && (
                  <span className="text-text-secondary">
                    {t('guardian.atEmployer', { employer: guardian.employer })}
                  </span>
                )}
              </p>
            </div>
          )}
          {canEdit && onEdit && (
            <div className="sm:col-span-2 flex items-center gap-2 mt-1">
              <Button variant="ghost" size="sm" onClick={onEdit}>
                {t('actions.editGuardian')}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// EMERGENCY CONTACT ROW
// ============================================================================

function EmergencyContactRow({ contact, index, may }: { contact: EmergencyContact; index: number; may: Reach }) {
  const { t } = useTranslation('academics')
  return (
    <div className="flex items-center gap-4 py-3 border-b border-border-tertiary last:border-0">
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[rgb(var(--state-danger-bg)/0.18)] flex items-center justify-center text-xs font-semibold text-[rgb(var(--state-danger-fg))]">
        {index + 1}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary">{contact.name}</p>
        <p className="text-xs text-text-secondary">{contact.relationship}</p>
      </div>
      {may === 'allowed' ? (
        <a
          href={`tel:${contact.phone}`}
          className="text-sm text-text-secondary hover:text-text-primary transition-colors flex items-center gap-1.5"
        >
          <Phone className="w-3.5 h-3.5" />
          {contact.phone}
        </a>
      ) : may === 'unknown' ? null : (
        <span className="text-sm text-text-secondary">{t(may === 'restricted' ? 'guardian.contactRestricted' : 'guardian.askOffice')}</span>
      )}
    </div>
  )
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function FamilyTab({
  student,
  schoolId,
  onAddGuardian,
  onEditGuardian,
  onRepairLink,
  repairingId,
  canEdit = true,
}: FamilyTabProps) {
  const { t } = useTranslation('academics')
  const user = useContext(ABACContext)?.user
  const isParentOrStudent =
    (user?.globalRole as string) === 'Parent' ||
    (user?.globalRole as string) === 'Student' ||
    Object.values(user?.assignments ?? {}).some((r) => r === 'Parent' || r === 'Student')
  const canSeePresence = !!user && !isParentOrStudent
  const presence = usePresenceSummary(canSeePresence)
  const studentName = [student.firstName, student.lastName].filter(Boolean).join(' ')
  const reach = useGuardianReach({ studentId: student.studentId, schoolId: schoolId ?? student.schoolId }, { enabled: !isParentOrStudent })
  const guardians = student.guardians || []
  const emergencyContacts = student.emergencyContacts || []
  // Giving access may email the guardian an invitation, so it is confirmed first.
  const [confirming, setConfirming] = useState<Guardian | null>(null)

  const sortedGuardians = groupGuardianRows(guardians).sort((a, b) => {
    if (a.guardian.isPrimary && !b.guardian.isPrimary) return -1
    if (!a.guardian.isPrimary && b.guardian.isPrimary) return 1
    return 0
  })

  const sortedEmergencyContacts = [...emergencyContacts].sort(
    (a, b) => (a.priority || 1) - (b.priority || 1)
  )

  return (
    <div className="space-y-8">
      {/* Guardians Section */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <Users className="w-4 h-4 text-[rgb(var(--state-info-fg))]" />
            {t('sections.guardians')}
            {sortedGuardians.length > 0 && (
              <span className="text-xs text-text-tertiary font-normal ml-1">
                ({sortedGuardians.length})
              </span>
            )}
          </h3>
          {canEdit && onAddGuardian && (
            <Button variant="ghost" size="sm" onClick={onAddGuardian}>
              <Plus className="w-3.5 h-3.5 mr-1" />
              {t('actions.add')}
            </Button>
          )}
        </div>

        {sortedGuardians.length === 0 ? (
          <div className="text-center py-12">
            <Users className="w-10 h-10 text-text-tertiary mx-auto mb-3" />
            <p className="text-text-secondary font-medium">{t('empty.noGuardians')}</p>
            <p className="text-sm text-text-tertiary mt-1">
              {t('empty.addGuardianDescription')}
            </p>
            {canEdit && onAddGuardian && (
              <Button variant="outline" size="sm" onClick={onAddGuardian} className="mt-4">
                <Plus className="w-4 h-4 mr-1.5" />
                {t('actions.addGuardian')}
              </Button>
            )}
          </div>
        ) : (
          <div>
            {sortedGuardians.map(({ guardian, relationships }, index) => (
              <GuardianRow
                key={guardian.guardianId || index}
                may={reach(guardian)}
                familyReader={isParentOrStudent}
                guardian={guardian}
                relationships={relationships}
                presence={canSeePresence && guardian.guardianId ? presence.data?.[guardian.guardianId] : undefined}
                studentName={studentName}
                onEdit={
                  guardian.guardianId
                    ? () => onEditGuardian?.(guardian.guardianId!)
                    : undefined
                }
                onRepairLink={onRepairLink ? () => setConfirming(guardian) : undefined}
                repairing={!!guardian.guardianId && repairingId === guardian.guardianId}
                canEdit={canEdit}
              />
            ))}
          </div>
        )}
      </section>

      {confirming && onRepairLink && (
        <ConfirmSheet
          open
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            onRepairLink(confirming)
            setConfirming(null)
          }}
          title={t('guardian.repair.confirmTitle', { name: `${confirming.firstName} ${confirming.lastName}` })}
          body={t('guardian.repair.confirmBody', { email: confirming.email ?? '' })}
          cancelLabel={t('actions.cancel')}
          confirmLabel={t(confirming.linkStatus === 'failed' ? 'guardian.repair.retry' : confirming.linkStatus === 'missing' ? 'guardian.repair.repair' : 'guardian.repair.give')}
        />
      )}

      {/* Emergency Contacts Section */}
      <section>
        <h3 className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-4">
          <AlertTriangle className="w-4 h-4 text-[rgb(var(--state-danger-fg))]" />
          {t('sections.emergencyContacts')}
          {emergencyContacts.length > 0 && (
            <span className="text-xs text-text-tertiary font-normal ml-1">
              ({emergencyContacts.length})
            </span>
          )}
        </h3>

        {sortedEmergencyContacts.length === 0 ? (
          <div className="text-center py-8">
            <AlertTriangle className="w-8 h-8 text-text-tertiary mx-auto mb-2" />
            <p className="text-sm text-text-secondary">{t('empty.noEmergencyContacts')}</p>
          </div>
        ) : (
          <div>
            {sortedEmergencyContacts.map((contact, index) => (
              <EmergencyContactRow key={index} contact={contact} index={index} may={reach({ name: contact.name, phone: contact.phone }, { anyone: true })} />
            ))}
          </div>
        )}
      </section>

      {/* Family Group (billing) Section — FB-1.8. Distinct from guardians above. */}
      <FamilyGroupPanel
        studentId={student.studentId}
        schoolId={schoolId}
        canEdit={canEdit}
      />
    </div>
  )
}
