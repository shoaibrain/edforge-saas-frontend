/**
 * The drawn Rooms settings page (shell-settings-rooms): classrooms by floor and
 * the shared rooms. Every row opens the rooms editor (`?manage=true`), where a
 * room is added, changed or deleted until the settings editors are drawn. The
 * drawn rules and scope lines are left out: the server holds no value for them.
 */
import { useNavigate } from '@tanstack/react-router'
import { ChevronRight, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useDockPlace } from '@edforge/config/dock-place'
import {
  ErrorState,
  PageHead,
  ReadOnlyLine,
  SettingsPage,
  SettingsSection,
  SettingsSkeleton,
  focusRingInset,
  useBreakpoint,
} from '@edforge/ui'
import { useActiveSchool } from '@/lib/shell-context'
import { useRoomsData } from './useRoomsData'
import { drawnRooms, type DrawnLine } from './rooms'
import { useRoomsText } from './parts'

const EDITOR = { to: '/academics/setup/rooms', search: { manage: true } as never }
const NAMED_UP_TO = 3

export function DrawnRoomsPage({ schoolId, readOnly, canCreate }: { schoolId: string; readOnly: boolean; canCreate: boolean }) {
  const { k, n, language } = useRoomsText()
  const { t } = useTranslation('nav')
  const { activeSchool } = useActiveSchool()
  const navigate = useNavigate()
  const data = useRoomsData(schoolId)
  const phone = useBreakpoint() === 'phone'
  useDockPlace({ shape: 'record', kind: 'SchoolSettings', back: { label: t('settings'), href: '/settings' } })

  const { classrooms, shared, severalBuildings } = drawnRooms(data.rows)
  const list = new Intl.ListFormat(language, { type: 'conjunction' })

  const floorName = (floor: number) =>
    floor >= 0 && floor <= 5 ? k(`drawn.floors.${floor}`) : k('drawn.floors.other', { n: localDigits(String(floor), language) })

  const title = (line: DrawnLine) => {
    if (line.room) return line.room
    if (line.floor === null) return line.building ?? k(classrooms.length > 1 ? 'drawn.otherClassrooms' : 'drawn.allClassrooms')
    const floor = floorName(line.floor)
    return severalBuildings && line.building ? k('drawn.floorIn', { floor, building: line.building }) : floor
  }

  const detail = (line: DrawnLine) => {
    if (line.room) return list.format(line.classes)
    const { names } = line
    if (names.length <= NAMED_UP_TO) return list.format(names)
    if (names.every((name) => /^\d+$/.test(name))) return k('drawn.range', { from: names[0], to: names[names.length - 1] })
    return k('drawn.more', { names: names.slice(0, 2).join(', '), n: n(names.length - 2) })
  }

  const row = 'flex min-h-14 w-full items-center gap-3 px-4 py-2'
  const inside = (line: DrawnLine, counted: boolean) => (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-base leading-5.5 font-medium">{title(line)}</b>
        {detail(line) && <small className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{detail(line)}</small>}
      </span>
      {counted && <span className="text-phone-subhead tabular-nums text-[rgb(var(--text-secondary))]">{n(line.names.length)}</span>}
    </>
  )

  // Someone who changes nothing gets the facts with nothing to press.
  const rows = (lines: DrawnLine[], counted: boolean) => (
    <ul role="list" className="m-0 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0">
      {lines.map((line) => (
        <li key={line.key} className="border-t border-[rgb(var(--separator))] first:border-t-0">
          {canCreate ? (
            <button type="button" onClick={() => void navigate(EDITOR)} className={`${row} cursor-pointer border-0 bg-transparent text-left font-[inherit] text-[rgb(var(--text-primary))] ${focusRingInset}`}>
              {inside(line, counted)}
              <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
            </button>
          ) : (
            <div className={row}>{inside(line, counted)}</div>
          )}
        </li>
      ))}
    </ul>
  )

  return (
    <SettingsPage
      busy={data.isLoading}
      head={<PageHead title={k('title')} sub={activeSchool?.name} schoolLine className={phone ? '[&>div]:mt-0' : undefined} />}
    >
      {data.isLoading ? (
        <SettingsSkeleton />
      ) : data.isError ? (
        <ErrorState title={k('drawn.loadFailed')} description={k('loadFailedBody')} onRetry={data.retry} />
      ) : data.rows.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
          <b>{k('drawn.emptyTitle')}</b>
          <span className="text-[rgb(var(--text-secondary))]">{k(canCreate ? 'drawn.emptyBody' : 'drawn.emptyBodyReadOnly')}</span>
          {canCreate && (
            <button type="button" className="ef-btn filled touch" onClick={() => void navigate(EDITOR)}>
              {k('drawn.add')}
            </button>
          )}
        </div>
      ) : (
        <>
          {classrooms.length > 0 && (
            <SettingsSection title={k('drawn.classrooms')}>
              {rows(classrooms, true)}
              {canCreate && (
                <button type="button" className="ef-tlink mx-2! mt-1 mb-0 phone:mb-3.5 inline-flex items-center gap-1.5 text-phone-subhead! leading-[1.35] font-semibold! text-tint-ink!" onClick={() => void navigate(EDITOR)}>
                  <Plus aria-hidden="true" className="h-4.5 w-4.5" />
                  {k('drawn.add')}
                </button>
              )}
            </SettingsSection>
          )}
          {shared.length > 0 && (
            <SettingsSection title={k('drawn.shared')} foot={k('drawn.foot')}>
              {rows(shared, false)}
            </SettingsSection>
          )}
        </>
      )}
      {readOnly && !data.isLoading && !data.isError && <ReadOnlyLine>{k('readOnly')}</ReadOnlyLine>}
    </SettingsPage>
  )
}
