/**
 * LayerList — the Calendars list (#717 CK-03a, N1 sidebar, N7 phone sheet):
 * each layer with a mark in its role's colour and an on/off control.
 * `sidebar`: checkbox rows under a "Calendars" header, the owner on the right.
 * `sheet`: grouped rows with switches, for the phone's Calendars sheet.
 */
import { useId, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn, focusRingInset } from '../../utils'
import { Switch } from '../forms/Switch'
import { GroupedList, ListRow } from '../hig/GroupedList'
import { ROLE_CLASSES, useCalendarKitText, type CalendarRole } from './kit'

export interface CalendarLayer {
  id: string
  label: string
  role: CalendarRole
  on: boolean
  /** Under the label in the sheet: "Bills due each day, with how many students". */
  detail?: string
  /** On the right in the sidebar: "Finance", "People". */
  owner?: string
  /** Sheet section. @default 'school' */
  group?: 'school' | 'other'
}

export interface LayerListProps {
  layers: readonly CalendarLayer[]
  onToggle: (id: string, on: boolean) => void
  /** @default 'sidebar' */
  variant?: 'sidebar' | 'sheet'
  /** A note under the list: who sees what. */
  footer?: ReactNode
  className?: string
}

function Mark({ role, className }: { role: CalendarRole; className?: string }) {
  return <span aria-hidden="true" className={cn('shrink-0 rounded', ROLE_CLASSES[role].mark, className)} />
}

const LIGHT_MARKS: readonly CalendarRole[] = ['closure', 'leave']

export function LayerList({ layers, onToggle, variant = 'sidebar', footer, className }: LayerListProps) {
  const text = useCalendarKitText()
  const headingId = useId()
  const title = text.t('layers.title', 'Calendars')

  if (variant === 'sheet') {
    const groups = [
      { id: 'school', header: text.t('layers.school', 'School'), items: layers.filter((l) => (l.group ?? 'school') === 'school') },
      { id: 'other', header: text.t('layers.financePeople', 'Finance and people'), items: layers.filter((l) => l.group === 'other') },
    ].filter((g) => g.items.length > 0)
    return (
      <div className={cn('flex flex-col gap-6', className)}>
        {groups.map((g) => (
          <GroupedList key={g.id} header={g.header}>
            {g.items.map((layer) => (
              <ListRow
                key={layer.id}
                title={layer.label}
                subtitle={layer.detail}
                leading={<Mark role={layer.role} className="h-4 w-4" />}
                control={<Switch checked={layer.on} onChange={(on) => onToggle(layer.id, on)} aria-label={layer.label} />}
              />
            ))}
          </GroupedList>
        ))}
        {footer && <p className="m-0 px-4 text-sm text-[rgb(var(--text-tertiary))]">{footer}</p>}
      </div>
    )
  }

  return (
    <section aria-labelledby={headingId} className={cn('flex flex-col', className)}>
      <h2 id={headingId} className="ef-hig-section-header m-0 px-1 pb-1.5 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
        {title}
      </h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {layers.map((layer) => (
          <li key={layer.id}>
            <button
              type="button"
              role="checkbox"
              aria-checked={layer.on}
              data-layer={layer.id}
              onClick={() => onToggle(layer.id, !layer.on)}
              className={cn(
                'flex min-h-10 w-full items-center gap-3 rounded-lg px-1 text-start text-base text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] phone:min-h-11',
                focusRingInset,
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded',
                  layer.on ? ROLE_CLASSES[layer.role].mark : 'border-2 border-[rgb(var(--border-primary))]',
                )}
              >
                {layer.on && (
                  <Check
                    className={cn(
                      'h-3.5 w-3.5',
                      LIGHT_MARKS.includes(layer.role) ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--background-secondary))]',
                    )}
                    strokeWidth={3}
                  />
                )}
              </span>
              <span className="min-w-0 flex-1 truncate">{layer.label}</span>
              {layer.owner && <span className="shrink-0 text-sm text-[rgb(var(--text-secondary))]">{layer.owner}</span>}
            </button>
          </li>
        ))}
      </ul>
      {footer && <p className="m-0 mt-3 px-1 text-sm text-[rgb(var(--text-tertiary))]">{footer}</p>}
    </section>
  )
}
