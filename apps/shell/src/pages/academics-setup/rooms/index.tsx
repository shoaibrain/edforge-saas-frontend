/**
 * Rooms (`/academics/setup/rooms`, SET-B9): the school's rooms by building and
 * floor, the class in each shift, a free-room filter, the classes with no room,
 * and a tier-2 delete that moves every class before deleting the room.
 */
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { DoorOpen } from 'lucide-react'
import { academicYearLabel, localDigits } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client'
import type { LocationResponseDto } from '@aibrains/shared-types'
import { InlineAlert, Select, useConfirm } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import { useActiveSchool, useSettings } from '@/lib/shell-context'
import { useShellLayout } from '@/hooks/useShellLayout'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import { useSetupBack } from '@/pages/settings/phone/shared'
import { useRoomsData } from './useRoomsData'
import { useMoveAndDeleteRoom } from './useRoomWrites'
import { RoomInspector } from './RoomInspector'
import { DeskRooms } from './DeskRooms'
import { PhoneRooms } from './PhoneRooms'
import type { RoomFilter } from './rooms'
import { useRoomsText } from './parts'

function useBack() {
  const { t } = useTranslation('nav')
  return useSetupBack(t('module.academics'), '/academics/setup')
}

export default function RoomsPage() {
  const { k } = useRoomsText()
  const back = useBack()
  const { activeSchoolId } = useActiveSchool()
  const access = useSchedulingAccess(activeSchoolId)
  const canCreate = usePermission('create', 'scheduling', activeSchoolId ?? undefined)
  const canEdit = usePermission('edit', 'scheduling', activeSchoolId ?? undefined)
  const canDelete = usePermission('delete', 'scheduling', activeSchoolId ?? undefined)
  const message = !activeSchoolId ? k('noSchool') : !access.canViewScheduling ? k('noAccess') : null
  if (message) {
    return (
      <SettingsFrame title={k('title')} width="narrow" back={back}>
        <InlineAlert variant="info">{message}</InlineAlert>
      </SettingsFrame>
    )
  }
  return <Rooms key={activeSchoolId} schoolId={activeSchoolId!} canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} back={back} />
}

interface RoomsProps {
  schoolId: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  back: ReturnType<typeof useBack>
}

function Rooms({ schoolId, canCreate, canEdit, canDelete, back }: RoomsProps) {
  const { k, n, language } = useRoomsText()
  const { calendarSystem } = useSettings()
  const layout = useShellLayout()
  const phone = layout === 'phone-portrait' || layout === 'phone-landscape'
  const data = useRoomsData(schoolId)
  const [filter, setFilter] = useState<RoomFilter>('all')
  const [inspector, setInspector] = useState<{ room: LocationResponseDto | null } | null>(null)
  const { confirm, sheet } = useConfirm()
  const remove = useMoveAndDeleteRoom(schoolId)
  const target = useRef<string | null>(null)
  const yearName = data.year ? localDigits(academicYearLabel(data.year, calendarSystem) || data.year.name, language) : ''
  const state = data.isLoading ? 'loading' : data.isError ? 'error' : 'ready'
  const stepState = data.rooms.length > 0 ? 'done' : 'todo'
  const targets = (room: LocationResponseDto) => data.rooms.filter((r) => r.locationId !== room.locationId)

  const del = async (room: LocationResponseDto) => {
    setInspector(null)
    const row = data.rows.find((r) => r.room.locationId === room.locationId)
    const sectionIds = [...new Set((row?.occupants ?? []).map((o) => o.sectionId))]
    const options = targets(room)
    if (sectionIds.length > 0 && options.length === 0) {
      toast.error(k('delete.noTarget'))
      return
    }
    target.current = options[0]?.locationId ?? null
    const ok = await confirm({
      tier: 2,
      title: k('delete.title', { room: room.roomNumber }),
      body: sectionIds.length > 0 ? k('delete.bodyClasses', { count: sectionIds.length, n: n(sectionIds.length) }) : k('delete.body'),
      impact:
        sectionIds.length > 0
          ? [
              {
                id: 'classes',
                icon: DoorOpen,
                tone: 'gold',
                title: k('delete.impact', { count: sectionIds.length, n: n(sectionIds.length) }),
                detail: row?.occupants.map((o) => o.name).join(', '),
                control: <MoveToPicker rooms={options} target={target} label={k('delete.moveTo')} />,
              },
            ]
          : undefined,
      caution: k('delete.caution'),
      confirmLabel: sectionIds.length > 0 ? k('delete.confirmMove') : k('delete.confirm'),
    })
    if (!ok) return
    if (sectionIds.length === 0) {
      remove.mutate(
        { room, sectionIds },
        {
          onSuccess: () => toast.success(k('delete.done', { room: room.roomNumber })),
          onError: (err) => toast.error(k('delete.failed'), { description: readApiError(err).message }),
        },
      )
      return
    }
    const destination = options.find((r) => r.locationId === target.current)
    if (!destination) {
      toast.error(k('delete.noTarget'))
      return
    }
    remove.mutate(
      { room, target: destination, sectionIds },
      {
        onSuccess: ({ moved }) =>
          toast.success(k('delete.done', { room: room.roomNumber }), {
            description: k('delete.moved', { count: moved, n: n(moved), room: destination.roomNumber }),
          }),
        onError: (err) => toast.error(k('delete.moveFailed'), { description: readApiError(err).message }),
      },
    )
  }

  const view = {
    data,
    state,
    caption: yearName ? k('caption', { year: yearName }) : '',
    filter,
    onFilter: setFilter,
    canEdit,
    canCreate,
    canDelete,
    stepState,
    onOpen: (room: LocationResponseDto | null) => setInspector({ room }),
    onDelete: (room: LocationResponseDto) => void del(room),
  } as const

  return (
    <>
      {phone ? <PhoneRooms {...view} back={back} /> : <DeskRooms {...view} />}
      {inspector && (
        <RoomInspector
          key={inspector.room?.locationId ?? 'new'}
          schoolId={schoolId}
          room={inspector.room}
          canEdit={canEdit}
          canCreate={canCreate}
          canDelete={canDelete}
          onClose={() => setInspector(null)}
          onDelete={(room) => void del(room)}
        />
      )}
      {sheet}
    </>
  )
}

function MoveToPicker({ rooms, target, label }: { rooms: LocationResponseDto[]; target: { current: string | null }; label: string }) {
  const [value, setValue] = useState<string | null>(rooms[0]?.locationId ?? null)
  return (
    <Select
      aria-label={label}
      value={value}
      onChange={(next) => {
        setValue(next)
        target.current = next
      }}
      options={rooms.map((room) => ({ value: room.locationId, label: room.roomNumber }))}
      placeholder={label}
    />
  )
}
