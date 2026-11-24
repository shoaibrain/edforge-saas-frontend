/**
 * Structure Tab — Departments (left) | Rooms (right), each with add, edit and delete.
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { usePermission } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { isRefusal, readApiError } from '@edforge/api-client'
import type { CreateDepartmentDto, Department, UpdateDepartmentDto } from '@edforge/types'
import type { CreateLocationDto, LocationResponseDto, LocationType, UpdateLocationDto } from '@aibrains/shared-types'
import { tenantService } from '@/services/tenant.service'
import {
  useLocations,
  useCreateLocation,
  useUpdateLocation,
  useDeleteLocation,
} from '@/hooks/useLocations'
import {
  Button,
  Checkbox,
  Drawer,
  DrawerFooter,
  Field,
  IconButton,
  InlineAlert,
  Input,
  Modal,
  ModalFooter,
  Select,
  Textarea,
} from '@edforge/ui'

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

type ScopeFilter = 'all' | 'school' | 'organization'

const ROOM_TYPE_COLORS: Record<string, { bg: string; text: string }> = {
  classroom: { bg: 'rgba(55,138,221,0.1)', text: '#378ADD' },
  lab: { bg: 'rgba(29,158,117,0.1)', text: '#1D9E75' },
  gym: { bg: 'rgba(29,158,117,0.1)', text: '#1D9E75' },
  auditorium: { bg: 'rgba(239,159,39,0.1)', text: '#EF9F27' },
  library: { bg: 'rgba(127,119,221,0.1)', text: '#7F77DD' },
  office: { bg: 'rgba(255,255,255,0.05)', text: 'rgb(var(--text-tertiary))' },
}

const LOCATION_TYPES: LocationType[] = ['classroom', 'lab', 'gym', 'auditorium', 'library', 'office', 'cafeteria', 'other']

interface RoomFormState {
  roomNumber: string
  buildingName: string
  floorNumber: string
  capacity: string
  locationType: LocationType
  isActive: boolean
  description: string
}

const EMPTY_ROOM_FORM: RoomFormState = {
  roomNumber: '',
  buildingName: '',
  floorNumber: '',
  capacity: '',
  locationType: 'classroom',
  isActive: true,
  description: '',
}

function roomToForm(room: LocationResponseDto): RoomFormState {
  return {
    roomNumber: room.roomNumber,
    buildingName: room.buildingName ?? '',
    floorNumber: room.floorNumber != null ? String(room.floorNumber) : '',
    capacity: room.capacity != null ? String(room.capacity) : '',
    locationType: room.locationType,
    isActive: room.isActive,
    description: room.description ?? '',
  }
}

const toInt = (value: string): number | undefined => (value.trim() ? parseInt(value, 10) : undefined)

/** Only the fields the operator changed; the server keeps every other value. */
function roomChanges(room: LocationResponseDto, form: RoomFormState): UpdateLocationDto {
  const before = roomToForm(room)
  const changes: UpdateLocationDto = {}
  if (form.roomNumber.trim() !== before.roomNumber) changes.roomNumber = form.roomNumber.trim()
  if (form.buildingName.trim() !== before.buildingName) changes.buildingName = form.buildingName.trim()
  if (form.floorNumber !== before.floorNumber) changes.floorNumber = toInt(form.floorNumber)
  if (form.capacity !== before.capacity) changes.capacity = toInt(form.capacity)
  if (form.locationType !== before.locationType) changes.locationType = form.locationType
  if (form.isActive !== before.isActive) changes.isActive = form.isActive
  if (form.description.trim() !== before.description) changes.description = form.description.trim()
  return changes
}

function useWriteError() {
  const { t } = useTranslation('settings')
  return (err: unknown) => toast.error(isRefusal(err) ? t('common.refused') : readApiError(err).message)
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

interface StructureTabProps {
  schoolId: string
}

export default function StructureTab({ schoolId }: StructureTabProps) {
  return (
    <div className="grid grid-cols-2 gap-5">
      <DepartmentsColumn schoolId={schoolId} />
      <RoomsColumn schoolId={schoolId} />
    </div>
  )
}

// ============================================================================
// DEPARTMENTS COLUMN
// ============================================================================

interface DepartmentForm {
  name: string
  code: string
  description: string
}

const EMPTY_DEPARTMENT_FORM: DepartmentForm = { name: '', code: '', description: '' }

function DepartmentsColumn({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const onWriteError = useWriteError()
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
    mutationFn: (data: CreateDepartmentDto) => tenantService.createDepartment(schoolId, data),
    onSuccess: () => {
      refresh()
      toast.success(t('schoolDepartments.toasts.created'))
      setModal(null)
    },
    onError: onWriteError,
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateDepartmentDto }) =>
      tenantService.updateDepartment(schoolId, id, data),
    onSuccess: () => {
      refresh()
      toast.success(t('schoolDepartments.toasts.updated'))
      setModal(null)
    },
    onError: onWriteError,
  })

  const deleteMutation = useMutation({
    mutationFn: (deptId: string) => tenantService.deleteDepartment(schoolId, deptId),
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
    <div>
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-sm font-bold text-[rgb(var(--text-primary))]">{t('schoolDepartments.title')}</h3>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> {t('schoolDepartments.actions.add')}
          </Button>
        )}
      </div>

      <div className="bg-[rgb(var(--background-primary))] border border-[rgba(255,255,255,0.06)] rounded-xl">
        <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.05)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[rgba(127,119,221,0.1)] flex items-center justify-center text-sm">🏛️</div>
            <div>
              <h4 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('schoolDepartments.title')}</h4>
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('schoolDepartments.description')}</p>
            </div>
          </div>
          <Select
            aria-label={t('schoolDepartments.filter.label')}
            size="sm"
            className="w-36"
            value={scopeFilter}
            onChange={v => { if (v) setScopeFilter(v as ScopeFilter) }}
            options={[
              { value: 'all', label: t('schoolDepartments.filter.all') },
              { value: 'school', label: t('schoolDepartments.scope.school') },
              { value: 'organization', label: t('schoolDepartments.scope.organization') },
            ]}
          />
        </div>

        {isLoading ? (
          <div className="p-4 animate-pulse space-y-2">
            {[1, 2, 3].map(i => <div key={i} className="h-10 bg-[rgb(var(--background-secondary))] rounded-lg" />)}
          </div>
        ) : filteredDepts.length > 0 ? (
          <div>
            {filteredDepts.map((dept) => {
              const isSchool = dept.scope === 'school'
              return (
                <div key={dept.id} className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(255,255,255,0.04)] last:border-b-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{dept.name}</span>
                    {dept.code && (
                      <span className="text-xs font-mono text-[rgb(var(--text-tertiary))]">{dept.code}</span>
                    )}
                    <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${
                      isSchool
                        ? 'bg-[rgba(55,138,221,0.1)] text-[#378ADD]'
                        : 'bg-[rgba(127,119,221,0.1)] text-[#7F77DD]'
                    }`}>
                      {isSchool ? t('schoolDepartments.scope.school') : t('schoolDepartments.scope.organization')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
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
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="p-8 text-center">
            <div className="text-2xl opacity-40 mb-2">👥</div>
            <h4 className="text-sm font-semibold text-[rgb(var(--text-secondary))] mb-1">{t('schoolDepartments.empty.title')}</h4>
            <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-64 mx-auto leading-relaxed">
              {t('schoolDepartments.empty.description')}
            </p>
          </div>
        )}
      </div>

      <div className="mt-2 bg-[rgba(127,119,221,0.04)] border border-[rgba(127,119,221,0.1)] rounded-lg px-3 py-2.5 text-xs text-[rgb(var(--text-tertiary))] leading-relaxed">
        {t('schoolDepartments.scopeHint.school')}<br />
        {t('schoolDepartments.scopeHint.organization')}
      </div>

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
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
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
              onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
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
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              rows={3}
              maxLength={500}
              resize="none"
              placeholder={t('schoolDepartments.form.descriptionPlaceholder')}
            />
          </Field>
          <ModalFooter>
            <Button type="button" variant="ghost" onClick={() => setModal(null)}>{t('common.cancel')}</Button>
            <Button
              type="submit"
              isLoading={saving}
              disabled={form.name.trim().length < 2 || (!editing && form.code.trim().length < 2)}
            >
              {editing ? t('common.saveChanges') : t('schoolDepartments.actions.create')}
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t('schoolDepartments.delete.title')}
        size="sm"
      >
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {t('schoolDepartments.delete.confirm', { name: deleting?.name ?? '' })}
        </p>
        <ModalFooter>
          <Button variant="ghost" onClick={() => setDeleting(null)}>{t('common.cancel')}</Button>
          <Button
            variant="danger"
            isLoading={deleteMutation.isPending}
            onClick={() => deleting && deleteMutation.mutate(deleting.id)}
          >
            {t('common.delete')}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  )
}

// ============================================================================
// ROOMS COLUMN
// ============================================================================

function RoomsColumn({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('settings')
  const onWriteError = useWriteError()
  const canCreate = usePermission('create', 'scheduling', schoolId)
  const canEdit = usePermission('edit', 'scheduling', schoolId)
  const canDelete = usePermission('delete', 'scheduling', schoolId)
  const [drawer, setDrawer] = useState<{ editing: LocationResponseDto | null } | null>(null)
  const [form, setForm] = useState<RoomFormState>(EMPTY_ROOM_FORM)
  const [deleting, setDeleting] = useState<LocationResponseDto | null>(null)

  const { data: locationsData, isLoading, error } = useLocations(schoolId)
  const rooms = locationsData?.items ?? []

  const createMutation = useCreateLocation(schoolId)
  const updateMutation = useUpdateLocation(schoolId)
  const deleteMutation = useDeleteLocation(schoolId)

  const editing = drawer?.editing ?? null
  const saving = createMutation.isPending || updateMutation.isPending

  const openCreate = () => {
    setForm(EMPTY_ROOM_FORM)
    setDrawer({ editing: null })
  }

  const openEdit = (room: LocationResponseDto) => {
    setForm(roomToForm(room))
    setDrawer({ editing: room })
  }

  const closeDrawer = () => setDrawer(null)

  const handleSave = () => {
    if (!form.roomNumber.trim()) {
      toast.error(t('schoolRooms.validation.roomNumberRequired'))
      return
    }
    if (editing) {
      const data = roomChanges(editing, form)
      if (Object.keys(data).length === 0) {
        closeDrawer()
        return
      }
      updateMutation.mutate(
        { locationId: editing.locationId, data },
        {
          onSuccess: () => {
            toast.success(t('schoolRooms.toasts.updated'))
            closeDrawer()
          },
          onError: onWriteError,
        },
      )
      return
    }
    const data: CreateLocationDto = {
      roomNumber: form.roomNumber.trim(),
      buildingName: form.buildingName.trim() || undefined,
      floorNumber: toInt(form.floorNumber),
      capacity: toInt(form.capacity),
      locationType: form.locationType,
      isActive: form.isActive,
      description: form.description.trim() || undefined,
    }
    createMutation.mutate(data, {
      onSuccess: () => {
        toast.success(t('schoolRooms.toasts.created'))
        closeDrawer()
      },
      onError: onWriteError,
    })
  }

  const handleDelete = () => {
    if (!deleting) return
    deleteMutation.mutate(deleting.locationId, {
      onSuccess: () => {
        toast.success(t('schoolRooms.toasts.deleted'))
        setDeleting(null)
      },
      onError: onWriteError,
    })
  }

  const updateField = <K extends keyof RoomFormState>(key: K, value: RoomFormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }))
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-sm font-bold text-[rgb(var(--text-primary))]">{t('schoolRooms.title')}</h3>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> {t('schoolRooms.actions.add')}
          </Button>
        )}
      </div>

      <div className="bg-[rgb(var(--background-primary))] border border-[rgba(255,255,255,0.06)] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[rgba(255,255,255,0.05)] flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[rgba(29,158,117,0.1)] flex items-center justify-center text-sm">📍</div>
          <div>
            <h4 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('schoolRooms.title')}</h4>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('schoolRooms.summary', { count: rooms.length, active: rooms.filter(r => r.isActive !== false).length })}
            </p>
          </div>
        </div>

        {isRefusal(error) ? (
          <div className="p-4">
            <InlineAlert variant="info">{t('schoolRooms.refused')}</InlineAlert>
          </div>
        ) : isLoading ? (
          <div className="p-4 animate-pulse">
            <div className="grid grid-cols-2 gap-2">
              {[1, 2, 3, 4].map(i => <div key={i} className="h-16 bg-[rgb(var(--background-secondary))] rounded-lg" />)}
            </div>
          </div>
        ) : rooms.length > 0 ? (
          <div className="p-4 grid grid-cols-2 gap-2">
            {rooms.map((room) => {
              const typeColor = ROOM_TYPE_COLORS[room.locationType] || ROOM_TYPE_COLORS.classroom
              return (
                <div key={room.locationId} className="bg-[rgba(255,255,255,0.02)] border border-[rgba(255,255,255,0.05)] rounded-lg px-3 py-2.5">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-sm font-bold text-[rgb(var(--text-primary))]">{room.roomNumber}</span>
                    <div className="flex items-center gap-0.5">
                      <span
                        // allow-presentation-style: room-type chip colors are data-driven (typeColor)
                        className="text-xs font-medium px-1.5 py-0.5 rounded"
                        style={{ background: typeColor.bg, color: typeColor.text }}
                      >
                        {t(`schoolRooms.types.${room.locationType}`, { defaultValue: room.locationType })}
                      </span>
                      {canEdit && (
                        <IconButton
                          icon={Pencil}
                          signature="edit"
                          iconSize={12}
                          className="h-6 w-6"
                          label={t('schoolRooms.actions.editNamed', { room: room.roomNumber })}
                          onClick={() => openEdit(room)}
                        />
                      )}
                      {canDelete && (
                        <IconButton
                          icon={Trash2}
                          signature="remove"
                          iconSize={12}
                          className="h-6 w-6"
                          label={t('schoolRooms.actions.deleteNamed', { room: room.roomNumber })}
                          onClick={() => setDeleting(room)}
                        />
                      )}
                    </div>
                  </div>
                  {room.buildingName && (
                    <div className="text-xs text-[rgb(var(--text-tertiary))]">{room.buildingName}</div>
                  )}
                  <div className="text-xs text-[rgb(var(--text-tertiary))] mt-1">
                    {room.capacity ? t('schoolRooms.capacitySeats', { count: room.capacity }) : ''}
                    {room.isActive === false ? ` · ${t('schoolRooms.status.inactive')}` : ''}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="p-8 text-center">
            <div className="text-2xl opacity-40 mb-2">📍</div>
            <h4 className="text-sm font-semibold text-[rgb(var(--text-secondary))] mb-1">{t('schoolRooms.empty.title')}</h4>
            <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-64 mx-auto leading-relaxed">
              {t('schoolRooms.empty.description')}
            </p>
          </div>
        )}
      </div>

      <Drawer
        open={drawer !== null}
        onClose={closeDrawer}
        title={editing ? t('schoolRooms.drawer.editTitle') : t('schoolRooms.drawer.addTitle')}
        description={editing ? t('schoolRooms.drawer.editDescription') : t('schoolRooms.drawer.addDescription')}
        size="sm"
      >
        <div className="p-6 space-y-4">
          <Field label={t('schoolRooms.form.roomNumber')} required>
            <Input
              value={form.roomNumber}
              onChange={e => updateField('roomNumber', e.target.value)}
              placeholder={t('schoolRooms.form.roomNumberPlaceholder')}
              maxLength={20}
            />
          </Field>
          <Field label={t('schoolRooms.form.buildingName')} optionalText={null}>
            <Input
              value={form.buildingName}
              onChange={e => updateField('buildingName', e.target.value)}
              placeholder={t('schoolRooms.form.buildingPlaceholder')}
              maxLength={100}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('schoolRooms.form.floor')} optionalText={null}>
              <Input
                type="number"
                value={form.floorNumber}
                onChange={e => updateField('floorNumber', e.target.value)}
                placeholder={t('schoolRooms.form.floorPlaceholder')}
              />
            </Field>
            <Field label={t('schoolRooms.form.capacity')} optionalText={null}>
              <Input
                type="number"
                value={form.capacity}
                onChange={e => updateField('capacity', e.target.value)}
                placeholder={t('schoolRooms.form.capacityPlaceholder')}
                min={1}
                max={500}
              />
            </Field>
          </div>
          <Select
            label={t('schoolRooms.form.roomType')}
            optionalText={null}
            value={form.locationType}
            onChange={v => updateField('locationType', (v as LocationType | null) ?? 'classroom')}
            options={LOCATION_TYPES.map(value => ({ value, label: t(`schoolRooms.types.${value}`) }))}
          />
          <Field label={t('schoolRooms.form.description')} optionalText={null}>
            <Textarea
              value={form.description}
              onChange={e => updateField('description', e.target.value)}
              rows={2}
              maxLength={255}
              resize="none"
              placeholder={t('schoolRooms.form.descriptionPlaceholder')}
            />
          </Field>
          <Checkbox
            id="room-active"
            label={t('schoolRooms.form.active')}
            checked={form.isActive}
            onChange={e => updateField('isActive', e.target.checked)}
          />
        </div>
        <DrawerFooter>
          <Button variant="ghost" onClick={closeDrawer}>{t('common.cancel')}</Button>
          <Button onClick={handleSave} isLoading={saving} disabled={!form.roomNumber.trim()}>
            {editing ? t('common.saveChanges') : t('schoolRooms.actions.create')}
          </Button>
        </DrawerFooter>
      </Drawer>

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t('schoolRooms.delete.title')}
        size="sm"
      >
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {t('schoolRooms.delete.confirm', { room: deleting?.roomNumber ?? '' })}
        </p>
        <ModalFooter>
          <Button variant="ghost" onClick={() => setDeleting(null)}>{t('common.cancel')}</Button>
          <Button variant="danger" isLoading={deleteMutation.isPending} onClick={handleDelete}>
            {t('common.delete')}
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  )
}
