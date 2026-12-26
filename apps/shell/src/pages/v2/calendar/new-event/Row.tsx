/** One line of a grouped form: its name, then its value at the end (kit .ae-row). */
import { useRef, useState, type ReactNode } from 'react'
import { ChevronsUpDown } from 'lucide-react'
import { cn } from '@edforge/ui'
import { PlainInput, PlainSelect, type PlainInputProps } from '@edforge/ui/forms'

export function Group({ children }: { children: ReactNode }) {
  return <div className="flex flex-col overflow-hidden rounded-[var(--radius-md)] bg-background-primary">{children}</div>
}

/** `id` names the control the words belong to; `named` makes the row a group that says them. */
export function Row({ name, id, named, sub, children }: { name: string; id?: string; named?: boolean; sub?: string; children: ReactNode }) {
  const className = 'min-w-0 flex-1 text-base leading-5.5'
  return (
    <div {...(named && { role: 'group', 'aria-label': name })} className="flex min-h-12 items-center gap-3 border-t-[0.5px] border-separator px-3.5 first:border-t-0">
      {id ? (
        <label htmlFor={id} className={className}>
          {name}
        </label>
      ) : (
        <span className={className}>{name}</span>
      )}
      {sub ? (
        <span className="flex min-w-0 flex-col items-end pb-1.5">
          {children}
          <span className="-mt-2.5 text-right text-xs text-text-secondary">{sub}</span>
        </span>
      ) : (
        children
      )}
    </div>
  )
}

const VALUE = 'text-right text-base font-medium leading-5.5 text-tint-ink'
const FIELD = 'min-h-8 rounded-md bg-background-secondary px-2 text-base leading-5.5 text-text-primary outline-2 -outline-offset-1 outline-tint tabular-nums'

export interface ValueField extends Pick<PlainInputProps, 'type' | 'value' | 'min' | 'maxLength' | 'placeholder'> {
  label: string
  onValue: (value: string) => void
}

/** The value reads as words; pressing it gives the browser's own field, open, until the person leaves it. */
export function EditableValue({ shown, invalid, faint, fields }: { shown: string; invalid?: string; faint?: boolean; fields: readonly ValueField[] }) {
  const [editing, setEditing] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  const wasOpen = useRef(false)
  if (!editing) {
    return (
      <button
        ref={(el) => {
          if (el && wasOpen.current) {
            wasOpen.current = false
            el.focus()
          }
        }}
        type="button"
        aria-describedby={invalid}
        onClick={() => setEditing(true)}
        className={cn(VALUE, 'min-h-11 cursor-pointer border-0 bg-transparent p-0', faint && 'font-medium text-text-tertiary', invalid && 'text-state-danger-fg line-through')}
      >
        {shown}
      </button>
    )
  }
  const close = (back: boolean) => {
    wasOpen.current = back
    setEditing(false)
  }
  return (
    <span
      ref={box}
      className="flex min-w-0 flex-wrap justify-end gap-1.5 py-1.5"
      onBlur={(event) => !box.current?.contains(event.relatedTarget) && close(false)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        close(true)
      }}
    >
      {fields.map(({ label, onValue, type = 'text', ...field }, i) => (
        <PlainInput
          key={label}
          {...field}
          type={type}
          ref={(el) => {
            if (i > 0 || !el || el.dataset.opened) return
            el.dataset.opened = 'true'
            el.focus()
            if (type === 'text') return
            try {
              el.showPicker()
            } catch {
              // The field is there to type in where the browser has no picker to open.
            }
          }}
          aria-label={label}
          aria-describedby={invalid}
          aria-invalid={invalid ? true : undefined}
          onChange={(event) => onValue(event.target.value)}
          className={cn(FIELD, type === 'text' && 'w-44')}
        />
      ))}
    </span>
  )
}

export interface Choice {
  value: string
  label: string
}

/** The browser's own picker, drawn as the value it holds: the hidden words give it its width. */
export function ChoiceValue({ id, value, options, onPick, icon, plain }: { id: string; value: string; options: readonly Choice[]; onPick: (value: string) => void; icon?: ReactNode; plain?: boolean }) {
  const shown = options.find((option) => option.value === value)?.label ?? ''
  const only = options.length === 1
  const ink = plain ? 'text-text-primary' : 'text-tint-ink'
  return (
    <span className={cn('relative inline-flex min-h-11 items-center gap-1.5 rounded-lg text-base font-medium leading-5.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tint', ink)}>
      <span className="inline-flex items-center gap-2">
        {icon}
        <span aria-hidden={!only} className={cn(!only && 'invisible')}>
          {shown}
        </span>
      </span>
      {!only && <ChevronsUpDown aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" strokeWidth={1.75} />}
      {!only && (
        <PlainSelect id={id} value={value} onChange={(event) => onPick(event.target.value)} className={cn('absolute inset-0 cursor-pointer text-right text-base font-medium leading-5.5 [text-align-last:right]', icon ? 'pl-8.5' : 'pl-0', 'pr-6', ink)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </PlainSelect>
      )}
    </span>
  )
}
