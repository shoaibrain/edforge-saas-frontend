/**
 * Rooms on tablet and desktop (canvas DeskRooms): the setup step bar, the free
 * filter, rooms by building and floor with the class in each shift, and the
 * classes still without a room. A room opens its inspector.
 */
import { Plus } from 'lucide-react'
import { Button, ErrorState, InlineAlert, PageHero, SegmentedControl, cn, focusRing, type MobilePageBack } from '@edforge/ui'
import { SettingsSkeleton } from '@/components/settings/SettingsShared'
import { SetupSteps } from '@/components/scheduling/SetupSteps'
import type { SetupStepState } from '@/components/scheduling/setup-steps'
import type { LocationResponseDto } from '@aibrains/shared-types'
import type { RoomsData } from './useRoomsData'
import { groupRooms, type BuildingGroup, type RoomFilter, type RoomRow } from './rooms'
import { OccupantChip, RoomTypeIcon, ShiftHeading, UnplacedNotice, roomAria, useRoomMeta, useRoomsText } from './parts'

export interface RoomsViewProps {
  data: RoomsData
  state: 'loading' | 'error' | 'ready'
  caption: string
  filter: RoomFilter
  onFilter: (filter: RoomFilter) => void
  canEdit: boolean
  canCreate: boolean
  canDelete: boolean
  stepState: SetupStepState | undefined
  onOpen: (room: LocationResponseDto | null) => void
  onDelete: (room: LocationResponseDto) => void
}

const CARD = 'flex min-h-32 flex-col gap-2 rounded-[14px] bg-[rgb(var(--background-secondary))] p-3 text-left shadow-sm ring-1 ring-[rgb(var(--border-primary)/0.22)]'

export function DeskRooms({ data, state, caption, filter, onFilter, canEdit, canCreate, canDelete, stepState, onOpen, onDelete, back }: RoomsViewProps & { back?: MobilePageBack }) {
  const { k, n } = useRoomsText()
  const groups = groupRooms(data.rows, filter)
  const shown = groups.reduce((sum, group) => sum + group.rooms.length, 0)
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-3.5 px-4 pb-9 pt-4 sm:px-7">
      {back && (
        <button type="button" className="ef-tlink self-start" onClick={back.onPress}>
          {back.label}
        </button>
      )}
      <SetupSteps active="rooms" status={stepState ? { rooms: stepState } : {}} />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <PageHero variant="page" title={k('title')} description={caption || undefined} className="pb-0 md:pb-0" />
        {canCreate && state === 'ready' && (
          <Button variant="outline" className="min-h-11" onClick={() => onOpen(null)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {k('addRoom')}
          </Button>
        )}
      </header>
      {state === 'loading' ? (
        <SettingsSkeleton rows={6} />
      ) : state === 'error' ? (
        <ErrorState size="card" title={k('loadFailed')} description={k('loadFailedBody')} action={<Button variant="secondary" onClick={data.retry}>{k('retry')}</Button>} />
      ) : data.rows.length === 0 ? (
        <Empty canCreate={canCreate} onAdd={() => onOpen(null)} />
      ) : (
        <>
          {!canEdit && <InlineAlert variant="info">{k('readOnly')}</InlineAlert>}
          <UnplacedNotice count={data.unplaced.length} names={data.unplaced.map((s) => s.sectionName?.trim() || s.sectionNumber?.trim() || s.courseName || '')} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              aria-label={k('filterLabel')}
              value={filter}
              onChange={(value) => onFilter(value as RoomFilter)}
              tabs={[
                { id: 'all', label: k('filter.all') },
                { id: 'morning', label: k('filter.morning') },
                { id: 'day', label: k('filter.day') },
              ]}
            />
            <span className="text-sm text-[rgb(var(--text-secondary))]">{k('shown', { count: shown, n: n(shown) })}</span>
          </div>
          {shown === 0 ? (
            <InlineAlert variant="info">{k(`filter.empty.${filter}`)}</InlineAlert>
          ) : (
            <div className="flex flex-col gap-5">
              {groups.map((group) => (
                <Building key={group.key} group={group} canDelete={canDelete} onOpen={onOpen} onDelete={onDelete} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Building({ group, canDelete, onOpen, onDelete }: { group: BuildingGroup; canDelete: boolean; onOpen: RoomsViewProps['onOpen']; onDelete: RoomsViewProps['onDelete'] }) {
  const { k } = useRoomsText()
  return (
    <section aria-labelledby={`building-${group.key}`} className="flex flex-col gap-2.5">
      <h2 id={`building-${group.key}`} className="m-0 text-phone-headline font-bold text-[rgb(var(--text-primary))]">
        {group.name ?? k('noBuilding')}
      </h2>
      {group.floors.map((floor) => (
        <div key={floor.floor ?? 'none'} className="flex flex-col gap-2">
          <h3 className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {floor.floor != null ? k('floor', { floor: floor.floor }) : k('noFloor')}
          </h3>
          <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
            {floor.rooms.map((row) => (
              <RoomCard key={row.room.locationId} row={row} canDelete={canDelete} onOpen={onOpen} onDelete={onDelete} />
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}

function RoomCard({ row, canDelete, onOpen, onDelete }: { row: RoomRow; canDelete: boolean; onOpen: RoomsViewProps['onOpen']; onDelete: RoomsViewProps['onDelete'] }) {
  const { k, n } = useRoomsText()
  const meta = useRoomMeta()
  const free = row.morning.length === 0 || row.day.length === 0
  return (
    <div className={cn(CARD, 'relative')}>
      <button type="button" onClick={() => onOpen(row.room)} aria-label={roomAria(row.room, k)} className={cn('flex min-h-11 flex-col gap-2 rounded-lg text-left', focusRing)}>
        <span className="flex items-start gap-2.5">
          <RoomTypeIcon type={row.room.locationType} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-phone-subhead font-bold text-[rgb(var(--text-primary))]">{row.room.roomNumber}</span>
            <span className="block truncate text-xs text-[rgb(var(--text-tertiary))]">{meta(row.room)}</span>
          </span>
          {free && <span className="inline-flex h-6 flex-none items-center rounded-full bg-[rgb(var(--state-success-bg))] px-2 text-2xs font-semibold text-[rgb(var(--state-success-fg))]">{k('free')}</span>}
        </span>
        <span className="flex flex-col gap-1.5">
          <ShiftRow shift="morning" occupants={row.morning} />
          <ShiftRow shift="day" occupants={row.day} />
          {row.none.length > 0 && <ShiftRow shift="none" occupants={row.none} />}
        </span>
      </button>
      {canDelete && (
        <button
          type="button"
          onClick={() => onDelete(row.room)}
          aria-label={k('delete.actionNamed', { room: row.room.roomNumber })}
          className={cn('absolute bottom-2 right-2 inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-semibold text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))]', focusRing)}
        >
          {k('delete.action')}
        </button>
      )}
      <span className="sr-only">{n(row.occupants.length)}</span>
    </div>
  )
}

function ShiftRow({ shift, occupants }: { shift: 'morning' | 'day' | 'none'; occupants: RoomRow['morning'] }) {
  const { k } = useRoomsText()
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <ShiftHeading shift={shift} />
      {occupants.length > 0 ? (
        <span className="flex min-w-0 flex-wrap gap-1">
          {occupants.map((occupant) => (
            <OccupantChip key={`${occupant.sectionId}-${shift}`} occupant={occupant} />
          ))}
        </span>
      ) : (
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{shift === 'none' ? '' : k('free')}</span>
      )}
    </span>
  )
}

function Empty({ canCreate, onAdd }: { canCreate: boolean; onAdd: () => void }) {
  const { k } = useRoomsText()
  return (
    <div className="flex flex-col items-center gap-2 rounded-[14px] bg-[rgb(var(--background-secondary))] px-6 py-14 text-center">
      <h2 className="m-0 text-phone-headline font-semibold text-[rgb(var(--text-primary))]">{k('empty.title')}</h2>
      <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k(canCreate ? 'empty.body' : 'empty.bodyReadOnly')}</p>
      {canCreate && (
        <Button className="mt-2 min-h-11" onClick={onAdd}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {k('addRoom')}
        </Button>
      )}
    </div>
  )
}
