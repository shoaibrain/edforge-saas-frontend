/**
 * Groups in the Organization rail (board: a short list and "Create group").
 * Each group opens to its members; edit and delete reuse the network form and
 * confirmation. Organization admins only, like the page around it.
 */
import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, InlineAlert } from '@edforge/ui'
import type { NetworkResponseDto } from '@aibrains/shared-types'
import { useNetworks } from '@/hooks/useEducationOrgs'
import type { OrgLabelKey } from '@/lib/settings/org-labels'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { cn } from '@/lib/utils'
import { DeleteNetworkModal, MemberPanel } from './OrgNetworkManager'
import { OrgNetworkForm } from './OrgNetworkForm'

export function OrgGroupsList({ labels, enabled }: { labels: Record<OrgLabelKey, string>; enabled: boolean }) {
  const { t } = useTranslation('settings')
  const { data, isLoading, isError, error } = useNetworks(undefined, enabled)
  const [form, setForm] = useState<{ mode: 'create' | 'edit'; id?: string } | null>(null)
  const [deleting, setDeleting] = useState<NetworkResponseDto | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const groups = data?.items ?? []
  const group = t(labels.group).toLowerCase()

  return (
    <div className="flex flex-col gap-3">
      {isLoading ? (
        <div className="h-16 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : isError ? (
        <InlineAlert variant="danger">{serverErrorMessage(error, t)}</InlineAlert>
      ) : groups.length === 0 ? (
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('organization.page.groupList.empty', { groupPlural: t(labels.groupPlural).toLowerCase() })}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {groups.map((g) => {
            const open = openId === g.id
            return (
              <li key={g.id} className="border-t border-[rgb(var(--border-secondary))] py-2 first:border-t-0">
                <div className="flex items-center gap-2 text-sm">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`group-members-${g.id}`}
                    onClick={() => setOpenId(open ? null : g.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-semibold text-[rgb(var(--text-primary))]"
                  >
                    <ChevronRight className={cn('h-4 w-4 flex-none transition-transform', open && 'rotate-90')} aria-hidden="true" />
                    <span className="truncate">{g.nameOfInstitution}</span>
                    <span className="sr-only">{t(open ? 'organization.page.groupList.hideMembers' : 'organization.page.groupList.showMembers')}</span>
                  </button>
                  <button
                    type="button"
                    className="font-semibold text-[rgb(var(--crayon-teal-ink))]"
                    aria-label={t('organization.page.editNamed', { name: g.nameOfInstitution })}
                    onClick={() => setForm({ mode: 'edit', id: g.id })}
                  >
                    {t('common.edit')}
                  </button>
                  <button
                    type="button"
                    className="font-semibold text-[rgb(var(--state-danger-fg))]"
                    aria-label={t('organization.page.deleteNamed', { name: g.nameOfInstitution })}
                    onClick={() => setDeleting(g)}
                  >
                    {t('common.delete')}
                  </button>
                </div>
                {open && (
                  <div id={`group-members-${g.id}`} className="mt-2 rounded-lg border border-[rgb(var(--border-secondary))]">
                    <MemberPanel network={g} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Button variant="outline" size="sm" className="self-start" onClick={() => setForm({ mode: 'create' })}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {t('organization.page.groupList.create', { group })}
      </Button>
      {form && <OrgNetworkForm open onClose={() => setForm(null)} mode={form.mode} editId={form.id} />}
      <DeleteNetworkModal open={!!deleting} onClose={() => setDeleting(null)} network={deleting} />
    </div>
  )
}
