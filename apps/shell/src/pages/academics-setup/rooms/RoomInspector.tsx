/**
 * The room inspector (canvas DeskRooms / PhoneRooms): type, seats, building and
 * floor. Runs as a drawer on desk and a bottom sheet on a phone, through the
 * Drawer's automatic presentation. A room's number is an Ed-Fi key, so the
 * server still has the last word on it being unique.
 */
import { useState } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { readApiError } from '@edforge/api-client'
import type { LocationResponseDto, LocationType } from '@aibrains/shared-types'
import { Button, Drawer, Field, Input, Select } from '@edforge/ui'
import { useCreateLocation, useUpdateLocation } from '@/hooks/useLocations'
import { ROOM_TYPES, emptyRoomForm, formFromInputs, roomChanges, roomFormOf, type RoomForm } from './rooms'
import { RoomTypeIcon, useRoomsText } from './parts'

export interface RoomInspectorProps {
  schoolId: string
  /** Null adds a room. */
  room: LocationResponseDto | null
  canEdit: boolean
  canCreate: boolean
  canDelete: boolean
  onClose: () => void
  onDelete: (room: LocationResponseDto) => void
}

export function RoomInspector({ schoolId, room, canEdit, canCreate, canDelete, onClose, onDelete }: RoomInspectorProps) {
  const { k } = useRoomsText()
  const create = useCreateLocation(schoolId)
  const update = useUpdateLocation(schoolId)
  const [form, setForm] = useState<RoomForm>(() => (room ? roomFormOf(room) : emptyRoomForm()))
  const [capacityText, setCapacityText] = useState(() => (room?.capacity != null ? String(room.capacity) : ''))
  const [floorText, setFloorText] = useState(() => (room?.floorNumber != null ? String(room.floorNumber) : ''))
  const [tried, setTried] = useState(false)
  const editable = room ? canEdit : canCreate
  const busy = create.isPending || update.isPending
  const nameMissing = tried && !form.roomNumber

  const set = (patch: Partial<RoomForm>) => {
    create.reset()
    update.reset()
    setForm((current) => ({ ...current, ...patch }))
  }
  const setSeats = (value: number | null) => {
    set({ capacity: value })
    setCapacityText(value != null ? String(value) : '')
  }

  const save = () => {
    setTried(true)
    const next = formFromInputs({ roomNumber: form.roomNumber, locationType: form.locationType, capacity: capacityText, buildingName: form.buildingName, floorNumber: floorText })
    if (!next.roomNumber) return
    const done = (added: boolean) => {
      toast.success(k(added ? 'inspector.added' : 'inspector.saved'))
      onClose()
    }
    const failed = (err: unknown) => toast.error(k('inspector.saveFailed'), { description: readApiError(err).message })
    if (room) {
      const changes = roomChanges(room, next)
      if (Object.keys(changes).length === 0) return onClose()
      update.mutate({ locationId: room.locationId, data: changes }, { onSuccess: () => done(false), onError: failed })
      return
    }
    create.mutate(
      {
        roomNumber: next.roomNumber,
        locationType: next.locationType,
        capacity: next.capacity ?? undefined,
        buildingName: next.buildingName || undefined,
        floorNumber: next.floorNumber ?? undefined,
        isActive: true,
      },
      { onSuccess: () => done(true), onError: failed },
    )
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={room ? k('inspector.editTitle', { room: room.roomNumber }) : k('inspector.addTitle')}
      icon={room ? <RoomTypeIcon type={room.locationType} /> : undefined}
      presentation="auto"
      size="sm"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col gap-2">
          {editable && (
            <Button className="min-h-11" onClick={save} isLoading={busy} disabled={nameMissing}>
              {k(room ? 'inspector.save' : 'inspector.add')}
            </Button>
          )}
          {room && canDelete && (
            <Button variant="outline" className="min-h-11 text-[rgb(var(--state-danger-fg))]" onClick={() => onDelete(room)} disabled={busy}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {k('delete.action')}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Field label={k('inspector.roomNumber')} error={nameMissing ? k('inspector.nameRequired') : undefined} required>
          <Input value={form.roomNumber} onChange={(e) => set({ roomNumber: e.target.value })} placeholder={k('inspector.roomNumberPlaceholder')} disabled={!editable} autoFocus={!room} />
        </Field>
        <Field label={k('inspector.type')}>
          <Select
            aria-label={k('inspector.type')}
            value={form.locationType}
            onChange={(value) => value && set({ locationType: value as LocationType })}
            options={ROOM_TYPES.map((type) => ({ value: type, label: k(`types.${type}`) }))}
            disabled={!editable}
          />
        </Field>
        <Field label={k('inspector.seats')} helperText={k('inspector.seatsHint')}>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11 w-11 flex-none px-0"
              aria-label={k('inspector.decrease')}
              onClick={() => setSeats(Math.max((form.capacity ?? 0) - 1, 0))}
              disabled={!editable}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Input
              inputMode="numeric"
              value={capacityText}
              onChange={(e) => {
                setCapacityText(e.target.value.replace(/[^0-9]/g, ''))
                set({ capacity: e.target.value.trim() ? Number.parseInt(e.target.value, 10) || 0 : null })
              }}
              aria-label={k('inspector.seats')}
              className="text-center tabular-nums"
              disabled={!editable}
            />
            <Button
              type="button"
              variant="outline"
              className="h-11 w-11 flex-none px-0"
              aria-label={k('inspector.increase')}
              onClick={() => setSeats((form.capacity ?? 0) + 1)}
              disabled={!editable}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </Field>
        <Field label={k('inspector.building')}>
          <Input value={form.buildingName} onChange={(e) => set({ buildingName: e.target.value })} placeholder={k('inspector.buildingPlaceholder')} disabled={!editable} />
        </Field>
        <Field label={k('inspector.floor')}>
          <Input
            inputMode="numeric"
            value={floorText}
            onChange={(e) => {
              setFloorText(e.target.value.replace(/[^0-9-]/g, ''))
              const parsed = Number.parseInt(e.target.value, 10)
              set({ floorNumber: Number.isFinite(parsed) ? parsed : null })
            }}
            placeholder={k('inspector.floorPlaceholder')}
            disabled={!editable}
          />
        </Field>
      </div>
    </Drawer>
  )
}
