/**
 * Rooms on phones (canvas PhoneRooms): the free filter, rooms by building and
 * floor, each with the class using it per shift; a room opens its sheet.
 * "Add room" is the dock's action.
 */
import { Plus } from 'lucide-react'
import { MobilePageFrame, SegmentedControl, cn, focusRing, type MobilePageBack } from '@edforge/ui'
import type { RoomsViewProps } from './DeskRooms'
import { groupRooms, type RoomFilter, type RoomRow } from './rooms'
import { OccupantChip, RoomTypeIcon, ShiftHeading, UnplacedNotice, roomAria, useRoomMeta, useRoomsText } from './parts'

export function PhoneRooms({ data, state, caption, filter, onFilter, canCreate, onOpen, back }: RoomsViewProps & { back: MobilePageBack }) {
  const { k, n } = useRoomsText()
  const groups = groupRooms(data.rows, filter)
  const shown = groups.reduce((sum, group) => sum + group.rooms.length, 0)
  return (
    <MobilePageFrame
      chrome="pushed"
      title={k('title')}
      titleDisplay="hidden"
      subtitle={caption || undefined}
      back={back}
      state={state}
      onRetry={data.retry}
      errorTitle={k('loadFailed')}
      primaryAction={canCreate ? { label: k('addRoom'), icon: Plus, onPress: () => onOpen(null) } : undefined}
    >
      {data.rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
          <h2 className="m-0 text-phone-headline font-semibold text-[rgb(var(--text-primary))]">{k('empty.title')}</h2>
          <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k(canCreate ? 'empty.body' : 'empty.bodyReadOnly')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <UnplacedNotice count={data.unplaced.length} names={data.unplaced.map((s) => s.sectionName?.trim() || s.sectionNumber?.trim() || s.courseName || '')} />
          <SegmentedControl
            aria-label={k('filterLabel')}
            value={filter}
            onChange={(value) => onFilter(value as RoomFilter)}
            tabs={[
              { id: 'all', label: k('filter.all') },
              { id: 'morning', label: k('filter.morning') },
              { id: 'day', label: k('filter.day') },
            ]}
            className="w-full [&>*]:flex-1"
          />
          <span className="px-1 text-xs text-[rgb(var(--text-tertiary))]">{k('shown', { count: shown, n: n(shown) })}</span>
          {shown === 0 ? (
            <p role="status" className="m-0 rounded-[14px] bg-[rgb(var(--background-secondary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">
              {k(`filter.empty.${filter}`)}
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.key} aria-labelledby={`p-building-${group.key}`} className="flex flex-col gap-1.5">
                <h2 id={`p-building-${group.key}`} className="m-0 px-1 pt-2 text-phone-footnote font-bold text-[rgb(var(--text-primary))]">
                  {group.name ?? k('noBuilding')}
                </h2>
                {group.floors.map((floor) => (
                  <div key={floor.floor ?? 'none'} className="flex flex-col">
                    <h3 className="m-0 px-1 pb-1 text-xs font-medium text-[rgb(var(--text-tertiary))]">{floor.floor != null ? k('floor', { floor: floor.floor }) : k('noFloor')}</h3>
                    <div className="overflow-hidden rounded-[14px] bg-[rgb(var(--background-secondary))]">
                      {floor.rooms.map((row, i) => (
                        <RoomRow key={row.room.locationId} row={row} first={i === 0} onOpen={onOpen} />
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            ))
          )}
        </div>
      )}
    </MobilePageFrame>
  )
}

function RoomRow({ row, first, onOpen }: { row: RoomRow; first: boolean; onOpen: RoomsViewProps['onOpen'] }) {
  const { k } = useRoomsText()
  const meta = useRoomMeta()
  const free = row.morning.length === 0 || row.day.length === 0
  return (
    <button
      type="button"
      onClick={() => onOpen(row.room)}
      aria-label={roomAria(row.room, k)}
      className={cn('flex min-h-13 w-full items-start gap-2.5 px-3 py-2.5 text-left', !first && 'border-t border-[rgb(var(--separator))]', focusRing)}
    >
      <RoomTypeIcon type={row.room.locationType} size="phone" />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline gap-2">
          <span className="truncate text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{row.room.roomNumber}</span>
          {free && <span className="inline-flex h-5 flex-none items-center rounded-full bg-[rgb(var(--state-success-bg))] px-1.5 text-2xs font-semibold text-[rgb(var(--state-success-fg))]">{k('free')}</span>}
        </span>
        <span className="truncate text-xs text-[rgb(var(--text-tertiary))]">{meta(row.room)}</span>
        <span className="flex flex-col gap-1">
          <ShiftRow shift="morning" occupants={row.morning} />
          <ShiftRow shift="day" occupants={row.day} />
          {row.none.length > 0 && <ShiftRow shift="none" occupants={row.none} />}
        </span>
      </span>
    </button>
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
