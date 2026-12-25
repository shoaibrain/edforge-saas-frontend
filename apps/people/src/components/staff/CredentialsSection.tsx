/**
 * CredentialsSection Component
 *
 * Card-based layout for staff credentials with expiration color-coding.
 * Consumes existing backend endpoints (no new backend work).
 */

import { useState } from 'react'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { SectionLoadFailed } from './SectionLoadFailed'
import { useTranslation } from '@edforge/i18n'
import { useConfirm } from '../people-ui/confirm'
import {
  Award,
  Plus,
  Edit2,
  Trash2,
  Loader2,
  ShieldCheck,
  Clock,
  AlertTriangle,
  FileText,
  ExternalLink,
} from 'lucide-react'
import type { CredentialResponseDto } from '@aibrains/shared-types'
import { useStaffCredentials, useDeleteCredential } from '../../hooks'
import { CredentialModal } from './CredentialModal'
import { formatDate } from '../../lib/utils'

// ============================================================================
// CONSTANTS
// ============================================================================

const CREDENTIAL_TYPE_COLORS: Record<string, string> = {
  certification: 'bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]',
  license: 'bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]',
  endorsement: 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]',
  degree: 'bg-[rgb(var(--state-warning-bg)/0.18)] text-[rgb(var(--state-warning-fg))]',
  registration: 'bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]',
  permit: 'bg-[rgb(var(--state-warning-bg)/0.18)] text-[rgb(var(--state-warning-fg))]',
  clearance: 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]',
  training: 'bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]',
  other: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

const VERIFICATION_STATUS_COLORS: Record<string, string> = {
  pending: 'bg-[rgb(var(--state-warning-bg)/0.18)] text-[rgb(var(--state-warning-fg))]',
  verified: 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]',
  rejected: 'bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))]',
  expired: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  revoked: 'bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))]',
}

const fadeInUp = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: 'easeOut' },
  },
}

const staggerChildren = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

// ============================================================================
// HELPERS
// ============================================================================

function getExpirationColor(credential: CredentialResponseDto): string {
  if (!credential.expirationDate) return 'text-[rgb(var(--text-tertiary))]'
  if (credential.isExpired) return 'text-[rgb(var(--state-danger-fg))]'
  if (credential.isExpiringSoon) return 'text-[rgb(var(--state-warning-fg))]'
  return 'text-[rgb(var(--state-success-fg))]'
}

function getExpirationLabel(credential: CredentialResponseDto, t: ReturnType<typeof useTranslation>['t']): string {
  if (!credential.expirationDate) return t('credentials.noExpiration')
  if (credential.isExpired) return t('credentials.expired')
  if (credential.daysUntilExpiration !== undefined && credential.daysUntilExpiration !== null) {
    if (credential.daysUntilExpiration <= 0) return t('credentials.expired')
    if (credential.daysUntilExpiration <= 90) return t('credentials.daysRemaining', { count: credential.daysUntilExpiration })
    return t('credentials.expiresOn', { date: formatDate(credential.expirationDate) })
  }
  return t('credentials.expiresOn', { date: formatDate(credential.expirationDate) })
}

/**
 * `snake_case` → `Title Case`. Null-safe: partial rows written outside the
 * app (a QA script left some) can omit any field, and one bad row must not
 * take the whole Records tab down.
 */
function humanize(key: string | null | undefined): string {
  if (typeof key !== 'string' || key === '') return ''
  return key.split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

type T = ReturnType<typeof useTranslation>['t']

/** Credential type label; a missing type reads as "Other". */
function formatCredentialType(type: string | null | undefined, t: T): string {
  if (typeof type !== 'string' || type === '') return t('credentials.types.other')
  return t(`credentials.types.${type}`, { defaultValue: humanize(type) })
}

/** Field / grade descriptor label; a missing one reads as nothing. */
function formatFieldDescriptor(field: string | null | undefined): string {
  return humanize(field)
}

/** Display name: the credential's name, else its type, else "Credential". */
function credentialDisplayName(credential: Partial<CredentialResponseDto>, t: T): string {
  const name = typeof credential.name === 'string' ? credential.name.trim() : ''
  if (name) return name
  if (credential.credentialTypeDescriptor) return formatCredentialType(credential.credentialTypeDescriptor, t)
  return t('credentials.fallbackName')
}

function typeColor(type: string | null | undefined): string {
  return (type && CREDENTIAL_TYPE_COLORS[type]) || CREDENTIAL_TYPE_COLORS.other
}

const asList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : []

// ============================================================================
// COMPONENT
// ============================================================================

export function CredentialsSection({ staffId, canManage = false }: {
  staffId: string
  /** Add, edit and delete. Off: the records read only (edit:staff manages them: the Principal or a TenantAdmin). */
  canManage?: boolean
}) {
  const { t } = useTranslation('people')
  const { ask, sheet: confirmSheet } = useConfirm()
  const { data: credentials, isLoading, isError, refetch } = useStaffCredentials(staffId)
  const deleteCredential = useDeleteCredential()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingCredential, setEditingCredential] = useState<CredentialResponseDto | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const handleEdit = (credential: CredentialResponseDto) => {
    setEditingCredential(credential)
    setModalOpen(true)
  }

  const handleAdd = () => {
    setEditingCredential(null)
    setModalOpen(true)
  }

  const handleDelete = async (credentialId: string) => {
    if (!(await ask({ title: t('common.phone.deleteCredential'), body: t('credentials.deleteConfirm'), confirmLabel: t('credentials.delete'), tone: 'danger' }))) return

    setDeletingId(credentialId)
    try {
      await deleteCredential.mutateAsync({ staffId, credentialId })
      toast.success(t('credentials.toasts.deleted'))
    } catch {
      toast.error(t('credentials.toasts.deleteFailed'))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <motion.div
      variants={staggerChildren}
      initial="hidden"
      animate="visible"
      className="space-y-6"
    >
      {/* Header */}
      <motion.div variants={fadeInUp} className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('tabs.credentials')}</h3>
          <p className="text-sm text-[rgb(var(--text-tertiary))] mt-1">
            {t('credentials.description')}
          </p>
        </div>
        {canManage && (
        <button
          type="button"
          onClick={handleAdd}
          className="flex items-center gap-2 px-3.5 py-2 bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] rounded-lg hover:bg-[rgb(var(--tint-pressed))] transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          {t('actions.addCredential')}
        </button>
        )}
      </motion.div>

      {/* Content */}
      <motion.div variants={fadeInUp}>
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 bg-[rgb(var(--background-secondary))] rounded-xl" />
            ))}
          </div>
        ) : isError && !credentials ? (
          <SectionLoadFailed onRetry={() => void refetch()} />
        ) : !credentials || credentials.length === 0 ? (
          <div className="text-center py-16 bg-[rgb(var(--background-secondary))] rounded-xl border-2 border-dashed border-[rgb(var(--border-secondary))]">
            <Award className="w-12 h-12 mx-auto mb-4 text-[rgb(var(--text-tertiary))] opacity-40" />
            <h4 className="font-medium text-[rgb(var(--text-secondary))] mb-2">{t('credentials.emptyTitle')}</h4>
            <p className="text-sm text-[rgb(var(--text-tertiary))] max-w-sm mx-auto">
              {t('credentials.emptyDescription')}
            </p>
            {canManage && (
            <button
              type="button"
              onClick={handleAdd}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-secondary-fg))] hover:text-[rgb(var(--text-primary))] transition-colors"
            >
              <Plus className="w-4 h-4" />
              {t('credentials.addFirst')}
            </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            {credentials.map((credential, index) => {
              const status: string = (credential.verificationStatus as string | undefined) || 'pending'
              const grades = asList(credential.gradeLevels)
              return (
              <motion.div
                key={credential.credentialId ?? `credential-${index}`}
                variants={fadeInUp}
                className="p-5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] hover:border-[rgb(var(--border-focus))] transition-all group"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-4 min-w-0">
                    {/* Type Icon */}
                    <div className={`p-3 rounded-xl flex-shrink-0 ${typeColor(credential.credentialTypeDescriptor)}`}>
                      <Award className="w-6 h-6" />
                    </div>

                    <div className="min-w-0">
                      {/* Name & ID */}
                      <h4 className="font-semibold text-[rgb(var(--text-primary))] truncate">
                        {credentialDisplayName(credential, t)}
                      </h4>
                      {credential.credentialIdentifier && (
                        <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5 font-mono">
                          {credential.credentialIdentifier}
                        </p>
                      )}

                      {/* Badges */}
                      <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium ${typeColor(credential.credentialTypeDescriptor)}`}>
                          {formatCredentialType(credential.credentialTypeDescriptor, t)}
                        </span>
                        {credential.credentialFieldDescriptor && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                            {formatFieldDescriptor(credential.credentialFieldDescriptor)}
                          </span>
                        )}
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${VERIFICATION_STATUS_COLORS[status] || VERIFICATION_STATUS_COLORS.pending}`}>
                          <ShieldCheck className="w-3 h-3" />
                          {humanize(status)}
                        </span>
                      </div>

                      {/* Details */}
                      <div className="flex items-center gap-4 mt-2 text-xs text-[rgb(var(--text-tertiary))] flex-wrap">
                        {credential.issuingOrganization && (
                          <span className="flex items-center gap-1">
                            <FileText className="w-3 h-3" />
                            {credential.issuingOrganization}
                          </span>
                        )}
                        {credential.issuanceDate && (
                          <span>{t('credentials.issued', { date: formatDate(credential.issuanceDate) })}</span>
                        )}
                        {credential.expirationDate && (
                          <span className={`flex items-center gap-1 ${getExpirationColor(credential)}`}>
                            {credential.isExpired ? (
                              <AlertTriangle className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            {getExpirationLabel(credential, t)}
                          </span>
                        )}
                        {credential.documentUrl && (
                          <a
                            href={credential.documentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-[rgb(var(--action-secondary-fg))] hover:underline"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {t('credentials.document')}
                          </a>
                        )}
                      </div>

                      {/* Grade Levels */}
                      {grades.length > 0 && (
                        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                          <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('credentials.grades')}</span>
                          {grades.map((grade) => (
                            <span
                              key={grade}
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]"
                            >
                              {formatFieldDescriptor(grade)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  {canManage && (
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity flex-shrink-0 ml-2">
                    <button
                      onClick={() => handleEdit(credential)}
                      className="p-2 rounded-lg hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))] transition-colors"
                      title={t('credentials.edit')}
                      aria-label={t('credentials.edit')}
                      type="button"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {credential.credentialId && (
                    <button
                      onClick={() => handleDelete(credential.credentialId)}
                      className="p-2 rounded-lg hover:bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-danger-fg))] transition-colors"
                      title={t('credentials.delete')}
                      aria-label={t('credentials.delete')}
                      type="button"
                      disabled={deletingId === credential.credentialId}
                    >
                      {deletingId === credential.credentialId ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                    )}
                  </div>
                  )}
                </div>
              </motion.div>
              )
            })}
          </div>
        )}
      </motion.div>

      {/* Modal */}
      <CredentialModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingCredential(null)
        }}
        staffId={staffId}
        credential={editingCredential}
      />
      {confirmSheet}
    </motion.div>
  )
}
