/**
 * OrgNetworkManager
 *
 * DataTable-based list of Education Organization Networks with CRUD actions
 * and inline member management via an expandable detail panel.
 */

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users,
  UserPlus,
  X,
  AlertTriangle,
} from 'lucide-react'
import { Button, Modal, ModalFooter, Select } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import type { NetworkResponseDto, NetworkAssociationResponseDto } from '@aibrains/shared-types'
import {
  useDeleteNetwork,
  useNetworkMembers,
  useAddNetworkMember,
  useRemoveNetworkMember,
  useLocalEducationAgencies,
  useEducationServiceCenters,
} from '@/hooks/useEducationOrgs'
import { schoolToday } from '@edforge/date-utils'

// ============================================================================
// MEMBER PANEL
// ============================================================================

export function MemberPanel({ network }: { network: NetworkResponseDto }) {
  const { t } = useTranslation('settings')
  const { data: membersData, isLoading } = useNetworkMembers(network.id)
  const addMemberMutation = useAddNetworkMember()
  const removeMemberMutation = useRemoveNetworkMember()
  const canManage = usePermission('manage', 'education-organizations')

  const { data: leas } = useLocalEducationAgencies()
  const { data: escs } = useEducationServiceCenters()

  const [showAddForm, setShowAddForm] = useState(false)
  const [selectedOrgId, setSelectedOrgId] = useState('')
  const [selectedOrgType, setSelectedOrgType] = useState<'localEducationAgency' | 'educationServiceCenter'>(
    'localEducationAgency',
  )

  const members = membersData?.items || []

  // Build org options from LEAs and ESCs, excluding already-added members
  const memberOrgIds = new Set(members.map((m) => m.memberEducationOrganizationId))
  const leaOptions = (leas?.items || []).filter((l) => !memberOrgIds.has(l.id))
  const escOptions = (escs?.items || []).filter((e) => !memberOrgIds.has(e.id))

  const handleAddMember = () => {
    if (!selectedOrgId) return
    addMemberMutation.mutate(
      {
        networkId: network.id,
        data: {
          networkId: network.id,
          memberEducationOrganizationId: selectedOrgId,
          memberType: selectedOrgType,
          beginDate: schoolToday(),
        },
      },
      {
        onSuccess: () => {
          setShowAddForm(false)
          setSelectedOrgId('')
        },
      },
    )
  }

  const handleRemoveMember = (member: NetworkAssociationResponseDto) => {
    removeMemberMutation.mutate({ networkId: network.id, memberId: member.id })
  }

  return (
    <div className="px-4 pb-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[rgb(var(--text-tertiary))]" />
          <span className="text-sm font-medium text-[rgb(var(--text-primary))]">
            {t('organization.networks.members.title', {
              count: members.length,
            })}
          </span>
        </div>
        {canManage && !showAddForm && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1 text-xs"
            onClick={() => setShowAddForm(true)}
          >
            <UserPlus className="w-3.5 h-3.5" />
            {t('organization.networks.members.addMember')}
          </Button>
        )}
      </div>

      {/* Add Member Form */}
      <AnimatePresence>
        {showAddForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex flex-col sm:flex-row sm:items-end gap-3 p-3 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))]"
          >
            <Select
              label={t('organization.networks.members.type')}
              className="sm:w-48"
              value={selectedOrgType}
              onChange={(v) => {
                setSelectedOrgType((v ?? 'localEducationAgency') as 'localEducationAgency' | 'educationServiceCenter')
                setSelectedOrgId('')
              }}
              options={[
                {
                  value: 'localEducationAgency',
                  label: t('organization.networks.members.districtOption'),
                },
                {
                  value: 'educationServiceCenter',
                  label: t('organization.networks.members.serviceCenterOption'),
                },
              ]}
            />
            <Select
              label={t('organization.networks.members.organization')}
              className="flex-1"
              placeholder={t('organization.networks.members.selectOrganization')}
              value={selectedOrgId || null}
              onChange={(v) => setSelectedOrgId(v ?? '')}
              options={
                selectedOrgType === 'localEducationAgency'
                  ? leaOptions.map((l) => ({
                      value: l.id,
                      label: l.nameOfInstitution,
                    }))
                  : escOptions.map((e) => ({
                      value: e.id,
                      label: e.nameOfInstitution,
                    }))
              }
            />
            <Button
              size="sm"
              onClick={handleAddMember}
              disabled={!selectedOrgId || addMemberMutation.isPending}
              isLoading={addMemberMutation.isPending}
            >
              {t('organization.networks.members.add')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('organization.networks.members.cancelAddAria')}
              onClick={() => {
                setShowAddForm(false)
                setSelectedOrgId('')
              }}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Member List */}
      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-[rgb(var(--background-tertiary))] animate-pulse" />
          ))}
        </div>
      ) : members.length === 0 ? (
        <p className="text-sm text-[rgb(var(--text-tertiary))] py-2">{t('organization.networks.members.empty')}</p>
      ) : (
        <div className="space-y-1">
          {members.map((member) => (
            <div
              key={member.id}
              className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[rgb(var(--background-tertiary))] transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{member.memberName}</span>
                <span className="text-xs text-[rgb(var(--text-tertiary))] capitalize">
                  {member.memberType === 'localEducationAgency' ? 'LEA' : 'ESC'}
                </span>
                <span className="text-xs text-[rgb(var(--text-tertiary))]">
                  {t('organization.networks.members.since', {
                    date: member.beginDate,
                  })}
                </span>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => handleRemoveMember(member)}
                  disabled={removeMemberMutation.isPending}
                  aria-label={t('organization.networks.members.removeAria', {
                    name: member.memberName,
                  })}
                  className="p-1 rounded text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg)/0.18)] transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// DELETE CONFIRMATION
// ============================================================================

export function DeleteNetworkModal({
  open,
  onClose,
  network,
}: {
  open: boolean
  onClose: () => void
  network: NetworkResponseDto | null
}) {
  const { t } = useTranslation('settings')
  const deleteMutation = useDeleteNetwork()

  if (!network) return null

  const handleDelete = () => {
    deleteMutation.mutate(network.id, {
      onSuccess: () => onClose(),
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('organization.networks.delete.title')}
      description={t('organization.networks.delete.description', {
        name: network.nameOfInstitution,
      })}
      size="md"
    >
      <div className="py-2">
        <div className="flex items-start gap-3 p-3 rounded-lg bg-[rgb(var(--state-danger-bg))] border border-[rgb(var(--state-danger-border)/0.35)]">
          <AlertTriangle className="w-5 h-5 text-[rgb(var(--state-danger-fg))] shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-medium text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]">
              {t('organization.delete.irreversible')}
            </p>
            <p className="mt-1 text-[rgb(var(--text-secondary))]">
              {t('organization.networks.delete.memberAssociationsRemoved')}
            </p>
          </div>
        </div>
      </div>

      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={deleteMutation.isPending}>
          {t('organization.actions.cancel')}
        </Button>
        <Button variant="danger" onClick={handleDelete} isLoading={deleteMutation.isPending}>
          {t('organization.networks.delete.confirm')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
