/**
 * The roll call's ⋯ control (P-5 board 3, R4-1). Present, Absent and Late
 * stay on the row; Excused, Remote and a note live behind one ⋯ per student:
 * a menu beside the row on wide screens, a sheet on the phone
 * (StudentRollSheet). Choosing a mark closes it and the ⋯ shows E or R.
 * Excused is absent with permission and counted apart; Remote joined from
 * home and counts as present.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, MoreHorizontal, PenLine } from 'lucide-react'
import { Textarea, cn, focusRing } from '@edforge/ui'
import type { RollEntry, RollStatus } from '../../../../../lib/progress-steps'
import { ROLL_MORE, isBehindMore } from '../../../../attendance/attendanceStatus'
import { moreAllowed, moreChoice, rollMoreTitle } from './roll-more'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface RollMoreButtonProps {
  name: string
  status: RollStatus | null
  onPress: () => void
  expanded?: boolean
  disabled?: boolean
  controls?: string
  t: Translate
  className?: string
}

/** The ⋯ button: shows E, R (or a saved H / ED) once a mark behind it is on. */
export function RollMoreButton({ name, status, onPress, expanded, disabled, controls, t, className }: RollMoreButtonProps) {
  const behind = isBehindMore(status) ? status : null
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={behind ? t('p5.roll.more.labelWith', { name, status: t(`attendance.status.${behind}.label`) }) : t('p5.roll.more.label', { name })}
      className={cn(
        'grid h-11 min-w-11 flex-none place-items-center rounded-lg px-1.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-35',
        behind
          ? 'border-2 border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]'
          : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]',
        focusRing,
        className,
      )}
    >
      {behind ? t(`attendance.status.${behind}.short`) : <MoreHorizontal className="h-5 w-5" aria-hidden="true" />}
    </button>
  )
}

export interface RollMoreMenuProps {
  name: string
  roll?: string | number | null
  entry: RollEntry
  locked: boolean
  readOnly: boolean
  onChoose: (status: RollStatus) => void
  onNote: (note: string) => void
  t: Translate
}

/** Wide screens: the ⋯ and its menu beside the row (Excused, Remote, Add a note). */
export function RollMoreMenu({ name, roll, entry, locked, readOnly, onChoose, onNote, t }: RollMoreMenuProps) {
  const [open, setOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    ;(items.current.find((el) => el && !el.disabled) ?? null)?.focus()
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const close = (focusTrigger = true) => {
    setOpen(false)
    setNoteOpen(false)
    if (focusTrigger) root.current?.querySelector<HTMLButtonElement>('[aria-haspopup]')?.focus()
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const live = items.current.filter((el): el is HTMLButtonElement => !!el && !el.disabled)
    if (live.length === 0) return
    e.preventDefault()
    const at = live.findIndex((el) => el === document.activeElement)
    live[(at + (e.key === 'ArrowDown' ? 1 : -1) + live.length) % live.length]?.focus()
  }

  const title = rollMoreTitle(name, roll, t)
  return (
    <div ref={root} className="relative flex-none" data-roll-detail>
      <RollMoreButton
        name={name}
        status={entry.status}
        expanded={open}
        controls={open ? `${id}-more` : undefined}
        disabled={readOnly && !isBehindMore(entry.status) && !entry.note}
        onPress={() => (open ? close(false) : setOpen(true))}
        t={t}
      />
      {open && (
        <div
          id={`${id}-more`}
          role="dialog"
          aria-label={title}
          onKeyDown={onKey}
          className="absolute end-0 top-full z-30 mt-1.5 flex w-80 flex-col gap-1 rounded-2xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-elevated))] p-2 shadow-popover"
        >
          <p className="m-0 px-2 pb-1 pt-1 text-xs font-semibold text-[rgb(var(--text-tertiary))]">{title}</p>
          <div role="menu" aria-label={title} className="flex flex-col">
            {ROLL_MORE.map((s, i) => {
              const on = entry.status === s
              const blocked = readOnly || !moreAllowed(s, locked)
              return (
                <button
                  key={s}
                  ref={(el) => {
                    items.current[i] = el
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={on}
                  disabled={blocked}
                  onClick={() => {
                    onChoose(moreChoice(entry.status, s))
                    close()
                  }}
                  className={cn(
                    'flex min-h-11 items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none disabled:cursor-not-allowed disabled:opacity-50',
                    'hover:bg-[rgb(var(--background-tertiary))] focus-visible:bg-[rgb(var(--background-tertiary))]',
                    on && 'bg-[rgb(var(--tint-soft))]',
                  )}
                >
                  <span aria-hidden="true" className={cn('grid h-8 w-8 flex-none place-items-center rounded-lg text-sm font-bold', on ? 'border-2 border-[rgb(var(--tint))] text-[rgb(var(--tint-ink))]' : 'text-[rgb(var(--text-secondary))]')}>
                    {t(`attendance.status.${s}.short`)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t(`attendance.status.${s}.label`)}</span>
                    <span className="text-xs text-[rgb(var(--text-secondary))]">{t(`p5.roll.more.${s}`)}</span>
                  </span>
                  {on && <Check className="h-4 w-4 flex-none text-[rgb(var(--tint))]" aria-hidden="true" />}
                </button>
              )
            })}
            {!noteOpen && !entry.note && (
              <button
                ref={(el) => {
                  items.current[ROLL_MORE.length] = el
                }}
                type="button"
                role="menuitem"
                disabled={readOnly}
                onClick={() => setNoteOpen(true)}
                className="flex min-h-11 items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none hover:bg-[rgb(var(--background-tertiary))] focus-visible:bg-[rgb(var(--background-tertiary))] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center text-[rgb(var(--text-secondary))]"><PenLine className="h-4 w-4" /></span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('p5.roll.more.note')}</span>
                  <span className="text-xs text-[rgb(var(--text-secondary))]">{t('p5.roll.more.noteHint')}</span>
                </span>
              </button>
            )}
          </div>
          {(noteOpen || !!entry.note) && (
            <div className="flex flex-col gap-1 px-2 pb-1">
              <label htmlFor={`${id}-note`} className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">{t('p5.roll.more.noteEdit')}</label>
              <Textarea
                id={`${id}-note`}
                autoFocus={noteOpen}
                value={entry.note}
                onChange={(e) => onNote(e.target.value)}
                aria-label={t('p5.roll.more.noteLabel', { name })}
                placeholder={t('classrooms.progress.roll.notePlaceholder')}
                disabled={readOnly}
                maxLength={500}
                rows={2}
              />
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('p5.roll.more.noteHint')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const PILL: Record<RollStatus, string> = {
  present: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  absent: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
  late: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  excused: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  remote: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  half_day: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  early_departure: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
}

/** A saved row's mark (P-5 board 4): the rows read as status pills until Change. */
export function RollPill({ status, t }: { status: RollStatus | null; t: Translate }) {
  return (
    <span className={cn('inline-flex h-7 flex-none items-center rounded-full px-2.5 text-xs font-semibold', status ? PILL[status] : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
      {status ? t(`attendance.status.${status}.label`) : t('p5.roll.unmarked')}
    </span>
  )
}
