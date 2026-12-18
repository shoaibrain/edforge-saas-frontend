/**
 * The papers by day (AC-13): each day the subjects that fall on it, the
 * grades that sit them. A subject moves by dragging it onto another day
 * (pointer devices) or by picking its day from its list (every device, and
 * assistive tech).
 */
import { useMemo, useState, type DragEvent } from 'react'
import { GripVertical } from 'lucide-react'
import { cn } from '@edforge/ui'
import { Select } from '@edforge/ui/forms'

export interface PaperDaySubject {
  subject: string
  label: string
  line: string
}

export interface PaperDay {
  date: string
  label: string
  subjects: readonly PaperDaySubject[]
}

export interface PaperDaysProps {
  days: readonly PaperDay[]
  options: readonly { date: string; label: string }[]
  hint: string
  dayLabel: (subject: string) => string
  onMove: (subject: string, date: string) => void
}

const TYPE = 'text/x-edforge-subject'

export function PaperDays({ days, options, hint, dayLabel, onMove }: PaperDaysProps) {
  const choices = useMemo(() => options.map((o) => ({ value: o.date, label: o.label })), [options])
  const [over, setOver] = useState<string | null>(null)
  const drop = (date: string) => (e: DragEvent) => {
    e.preventDefault()
    setOver(null)
    const subject = e.dataTransfer.getData(TYPE)
    if (subject) onMove(subject, date)
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[0.8125rem] leading-[1.125rem] text-text-secondary">{hint}</p>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {days.map((d) => (
          <li
            key={d.date}
            data-paper-day={d.date}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(TYPE)) return
              e.preventDefault()
              setOver(d.date)
            }}
            onDragLeave={() => setOver((o) => (o === d.date ? null : o))}
            onDrop={drop(d.date)}
            className={cn('rounded-[var(--radius-md)] bg-background-tertiary p-2', over === d.date && 'ring-2 ring-tint')}
          >
            <div className="px-1.5 pb-1.5 text-[0.8125rem] font-semibold leading-[1.125rem] text-text-secondary">{d.label}</div>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {d.subjects.map((s) => (
                <li
                  key={s.subject}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(TYPE, s.subject)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[var(--radius-sm)] bg-background-secondary px-2 py-2"
                >
                  <GripVertical aria-hidden="true" className="hidden h-4 w-4 flex-none cursor-grab text-text-tertiary [@media(pointer:fine)]:block" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-semibold leading-5 text-text-primary">{s.label}</span>
                    <span className="text-xs leading-4 text-text-secondary">{s.line}</span>
                  </span>
                  <Select
                    aria-label={dayLabel(s.label)}
                    size="sm"
                    options={choices}
                    value={d.date}
                    onChange={(v) => v && onMove(s.subject, v)}
                    className="w-auto max-w-full"
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  )
}
