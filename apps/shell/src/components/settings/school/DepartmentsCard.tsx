/**
 * A school's departments, with add, edit and delete. Moved from the school
 * page's Structure tab (SS18); the reads, writes and permission checks are
 * the tab's.
 */

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { usePermission } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import type { CreateDepartmentDto, Department, UpdateDepartmentDto } from '@edforge/types'
import { Button, Field, IconButton, Input, Modal, ModalFooter, Select, Textarea } from '@edforge/ui'
import { tenantService } from '@/services/tenant.service'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import { ConfirmDeleteModal } from '@/components/settings/ConfirmDeleteModal'
import { SettingsCard, SettingsRow } from '@/components/settings/SettingsShared'
import { cn } from '@/lib/utils'
import { useSchoolWriteError } from './useSchoolWriteError'

type ScopeFilter = 'all' | 'school' | 'organization'

interface DepartmentForm {
  name: string
  code: string
  description: string
}

const EMPTY_DEPARTMENT_FORM: DepartmentForm = { name: '', code: '', description: '' }

const SCOPE_CHIP: Record<'school' | 'organization', string> = {
  school: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  organization: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
}

export function DepartmentsCard({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const onWriteError = useSchoolWriteError()
  const canCreate = usePermission('create', 'departments', schoolId)
  const canEdit = usePermission('edit', 'departments', schoolId)
  const canDelete = usePermission('delete', 'departments', schoolId)
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all')
  const [modal, setModal] = useState<{ editing: Department | null } | null>(null)
  const [form, setForm] = useState<DepartmentForm>(EMPTY_DEPARTMENT_FORM)
  const [deleting, setDeleting] = useState<Department | null>(null)

  const { data: departments = [], isLoading } = useQuery({
    queryKey: ['departments', schoolId],
    queryFn: () => tenantService.getDepartments(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })

  const filteredDepts = departments.filter((d) => scopeFilter === 'all' || d.scope === scopeFilter)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['departments', schoolId] })

  const createMutation = useMutation({
    mutationFn: (data: CreateDepartmentDto) => tenantService.createDepartment(schoolId, data, REFUSAL_SHOWN),
    onSuccess: () => {
      refresh()
      toast.success(t('schoolDepartments.toasts.created'))
      setModal(null)
    },
    onError: onWriteError,
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateDepartmentDto }) =>
      tenantService.updateDepartment(schoolId, id, data, REFUSAL_SHOWN),
    onSuccess: () => {
      refresh()
      toast.success(t('schoolDepartments.toasts.updated'))
      setModal(null)
    },
    onError: onWriteError,
  })

  const deleteMutation = useMutation({
    mutationFn: (deptId: string) => tenantService.deleteDepartment(schoolId, deptId, REFUSAL_SHOWN),
    onSuccess: () => {
      refresh()
      toast.success(t('schoolDepartments.toasts.deleted'))
      setDeleting(null)
    },
    onError: onWriteError,
  })

  const openCreate = () => {
    setForm(EMPTY_DEPARTMENT_FORM)
    setModal({ editing: null })
  }

  const openEdit = (dept: Department) => {
    setForm({ name: dept.name, code: dept.code, description: dept.description ?? '' })
    setModal({ editing: dept })
  }

  const editing = modal?.editing ?? null
  const saving = createMutation.isPending || updateMutation.isPending

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    const name = form.name.trim()
    const description = form.description.trim()
    if (editing) {
      const data: UpdateDepartmentDto = {}
      if (name !== editing.name) data.name = name
      if (description !== (editing.description ?? '')) data.description = description
      if (Object.keys(data).length === 0) {
        setModal(null)
        return
      }
      updateMutation.mutate({ id: editing.id, data })
      return
    }
    createMutation.mutate({
      name,
      code: form.code.trim().toUpperCase(),
      scope: 'school',
      description: description || undefined,
    })
  }

  return (
    <>
      <SettingsCard
        title={t('schoolDepartments.title')}
        description={t('schoolDepartments.description')}
        actions={
          <>
            <Select
              aria-label={t('schoolDepartments.filter.label')}
              size="sm"
              className="w-36"
              value={scopeFilter}
              onChange={(v) => {
                if (v) setScopeFilter(v as ScopeFilter)
              }}
              options={[
                { value: 'all', label: t('schoolDepartments.filter.all') },
                { value: 'school', label: t('schoolDepartments.scope.school') },
                { value: 'organization', label: t('schoolDepartments.scope.organization') },
              ]}
            />
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {t('schoolDepartments.actions.add')}
              </Button>
            )}
          </>
        }
        footer={
          <span>
            {t('schoolDepartments.scopeHint.school')} {t('schoolDepartments.scopeHint.organization')}
          </span>
        }
      >
        {isLoading ? (
          <div className="flex animate-pulse flex-col gap-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-[rgb(var(--background-tertiary))]" />
            ))}
          </div>
        ) : filteredDepts.length > 0 ? (
          <div>
            {filteredDepts.map((dept) => {
              const isSchool = dept.scope === 'school'
              return (
                <SettingsRow
                  key={dept.id}
                  title={dept.name}
                  description={
                    <span className="flex flex-wrap items-center gap-2">
                      {dept.code && <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{dept.code}</span>}
                      <span className={cn('rounded-md px-1.5 py-0.5 text-xs font-medium', SCOPE_CHIP[isSchool ? 'school' : 'organization'])}>
                        {isSchool ? t('schoolDepartments.scope.school') : t('schoolDepartments.scope.organization')}
                      </span>
                    </span>
                  }
                  action={
                    canEdit || canDelete ? (
                      <span className="flex items-center gap-1">
                        {canEdit && isSchool && (
                          <IconButton
                            icon={Pencil}
                            signature="edit"
                            iconSize={14}
                            className="h-7 w-7"
                            label={t('schoolDepartments.actions.editNamed', { name: dept.name })}
                            onClick={() => openEdit(dept)}
                          />
                        )}
                        {canDelete && (
                          <IconButton
                            icon={Trash2}
                            signature="remove"
                            iconSize={14}
                            className="h-7 w-7"
                            label={t('schoolDepartments.actions.deleteNamed', { name: dept.name })}
                            onClick={() => setDeleting(dept)}
                          />
                        )}
                      </span>
                    ) : undefined
                  }
                />
              )
            })}
          </div>
        ) : (
          <div className="py-4 text-center">
            <b className="block text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('schoolDepartments.empty.title')}</b>
            <span className="block text-sm text-[rgb(var(--text-tertiary))]">{t('schoolDepartments.empty.description')}</span>
          </div>
        )}
      </SettingsCard>

      <Modal
        open={modal !== null}
        onClose={() => setModal(null)}
        title={editing ? t('schoolDepartments.form.editTitle') : t('schoolDepartments.form.createTitle')}
        description={editing ? t('schoolDepartments.form.editDescription') : t('schoolDepartments.form.createDescription')}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label={t('schoolDepartments.form.name')} required>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder={t('schoolDepartments.form.namePlaceholder')}
              required
              minLength={2}
              maxLength={100}
            />
          </Field>
          <Field
            label={t('schoolDepartments.form.code')}
            required={!editing}
            readOnly={!!editing}
            helperText={editing ? undefined : t('schoolDepartments.form.codeHint')}
            lockedReason={editing ? t('schoolDepartments.form.codeLocked') : undefined}
          >
            <Input
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              className="font-mono"
              placeholder={t('schoolDepartments.form.codePlaceholder')}
              required={!editing}
              readOnly={!!editing}
              minLength={2}
              maxLength={10}
            />
          </Field>
          <Field label={t('schoolDepartments.form.description')} optionalText={t('common.optional')}>
            <Textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              rows={3}
              maxLength={500}
              resize="none"
              placeholder={t('schoolDepartments.form.descriptionPlaceholder')}
            />
          </Field>
          <ModalFooter>
            <Button type="button" variant="ghost" onClick={() => setModal(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={saving} disabled={form.name.trim().length < 2 || (!editing && form.code.trim().length < 2)}>
              {editing ? t('common.saveChanges') : t('schoolDepartments.actions.create')}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={deleting !== null}
        title={t('schoolDepartments.delete.title')}
        message={t('schoolDepartments.delete.confirm', { name: deleting?.name ?? '' })}
        isPending={deleteMutation.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </>
  )
}
