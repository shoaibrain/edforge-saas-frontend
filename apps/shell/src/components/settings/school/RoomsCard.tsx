/**
 * A school's rooms, with add, edit and delete. Moved from the school page's
 * Structure tab (SS18); the reads, writes, validation and permission checks
 * are the tab's. An edit sends only the fields that changed.
 */

import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { usePermission } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { isRefusal, readApiError } from '@edforge/api-client'
import type { CreateLocationDto, LocationResponseDto, LocationType, UpdateLocationDto } from '@aibrains/shared-types'
import { Button, Checkbox, Drawer, DrawerFooter, Field, IconButton, InlineAlert, Input, Select, Textarea } from '@edforge/ui'
import { useCreateLocation, useDeleteLocation, useLocations, useUpdateLocation } from '@/hooks/useLocations'
import { ConfirmDeleteModal } from '@/components/settings/ConfirmDeleteModal'
import { SettingsCard, SettingsRow } from '@/components/settings/SettingsShared'
import { cn } from '@/lib/utils'
import { useSchoolWriteError } from './useSchoolWriteError'

const LOCATION_TYPES: LocationType[] = ['classroom', 'lab', 'gym', 'auditorium', 'library', 'office', 'cafeteria', 'other']

const NEUTRAL_CHIP = 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'
const ROOM_TYPE_CHIP: Partial<Record<LocationType, string>> = {
  classroom: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  lab: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gym: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  auditorium: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  library: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
}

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

export function RoomsCard({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('settings')
  const onWriteError = useSchoolWriteError()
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

  const onSaveError = (err: unknown) => {
    const status = readApiError(err).status
    if (status !== undefined && status >= 500) toast.error(t('schoolRooms.toasts.saveFailed'))
    else onWriteError(err)
  }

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
          onError: onSaveError,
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
      onError: onSaveError,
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
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <>
      <SettingsCard
        title={t('schoolRooms.title')}
        description={t('schoolRooms.summary', { count: rooms.length, active: rooms.filter((r) => r.isActive !== false).length })}
        actions={
          canCreate ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {t('schoolRooms.actions.add')}
            </Button>
          ) : undefined
        }
      >
        {isRefusal(error) ? (
          <InlineAlert variant="info">{t('schoolRooms.refused')}</InlineAlert>
        ) : isLoading ? (
          <div className="flex animate-pulse flex-col gap-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-[rgb(var(--background-tertiary))]" />
            ))}
          </div>
        ) : rooms.length > 0 ? (
          <div>
            {rooms.map((room) => {
              const details = [
                room.buildingName,
                room.capacity ? t('schoolRooms.capacitySeats', { count: room.capacity }) : '',
                room.isActive === false ? t('schoolRooms.status.inactive') : '',
              ].filter(Boolean)
              return (
                <SettingsRow
                  key={room.locationId}
                  title={<span className="break-words">{room.roomNumber}</span>}
                  description={
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn('rounded-md px-1.5 py-0.5 text-xs font-medium', ROOM_TYPE_CHIP[room.locationType] ?? NEUTRAL_CHIP)}>
                        {t(`schoolRooms.types.${room.locationType}`, { defaultValue: room.locationType })}
                      </span>
                      {details.length > 0 && <span className="text-[rgb(var(--text-tertiary))]">{details.join(' · ')}</span>}
                    </span>
                  }
                  action={
                    canEdit || canDelete ? (
                      <span className="flex items-center gap-1">
                        {canEdit && (
                          <IconButton
                            icon={Pencil}
                            signature="edit"
                            iconSize={14}
                            className="h-7 w-7"
                            label={t('schoolRooms.actions.editNamed', { room: room.roomNumber })}
                            onClick={() => openEdit(room)}
                          />
                        )}
                        {canDelete && (
                          <IconButton
                            icon={Trash2}
                            signature="remove"
                            iconSize={14}
                            className="h-7 w-7"
                            label={t('schoolRooms.actions.deleteNamed', { room: room.roomNumber })}
                            onClick={() => setDeleting(room)}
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
            <b className="block text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('schoolRooms.empty.title')}</b>
            <span className="block text-sm text-[rgb(var(--text-tertiary))]">{t('schoolRooms.empty.description')}</span>
          </div>
        )}
      </SettingsCard>

      <Drawer
        open={drawer !== null}
        onClose={closeDrawer}
        title={editing ? t('schoolRooms.drawer.editTitle') : t('schoolRooms.drawer.addTitle')}
        description={editing ? t('schoolRooms.drawer.editDescription') : t('schoolRooms.drawer.addDescription')}
        size="sm"
      >
        <div className="space-y-4 p-6">
          <Field label={t('schoolRooms.form.roomNumber')} required>
            <Input
              value={form.roomNumber}
              onChange={(e) => updateField('roomNumber', e.target.value)}
              placeholder={t('schoolRooms.form.roomNumberPlaceholder')}
              maxLength={20}
            />
          </Field>
          <Field label={t('schoolRooms.form.buildingName')} optionalText={null}>
            <Input
              value={form.buildingName}
              onChange={(e) => updateField('buildingName', e.target.value)}
              placeholder={t('schoolRooms.form.buildingPlaceholder')}
              maxLength={100}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('schoolRooms.form.floor')} optionalText={null}>
              <Input
                type="number"
                value={form.floorNumber}
                onChange={(e) => updateField('floorNumber', e.target.value)}
                placeholder={t('schoolRooms.form.floorPlaceholder')}
              />
            </Field>
            <Field label={t('schoolRooms.form.capacity')} optionalText={null}>
              <Input
                type="number"
                value={form.capacity}
                onChange={(e) => updateField('capacity', e.target.value)}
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
            onChange={(v) => updateField('locationType', (v as LocationType | null) ?? 'classroom')}
            options={LOCATION_TYPES.map((value) => ({ value, label: t(`schoolRooms.types.${value}`) }))}
          />
          <Field label={t('schoolRooms.form.description')} optionalText={null}>
            <Textarea
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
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
            onChange={(e) => updateField('isActive', e.target.checked)}
          />
        </div>
        <DrawerFooter>
          <Button variant="ghost" onClick={closeDrawer}>
            {t('common.cancel')}
          </Button>
          <Button onClick={handleSave} isLoading={saving} disabled={!form.roomNumber.trim()}>
            {editing ? t('common.saveChanges') : t('schoolRooms.actions.create')}
          </Button>
        </DrawerFooter>
      </Drawer>

      <ConfirmDeleteModal
        open={deleting !== null}
        title={t('schoolRooms.delete.title')}
        message={t('schoolRooms.delete.confirm', { room: deleting?.roomNumber ?? '' })}
        isPending={deleteMutation.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
      />
    </>
  )
}
