/**
 * Write a notice's own pieces, as notices__compose.css draws them: the choice
 * chips, the picked families, the acknowledge switch and what readers get
 * beside the steps (the lock-screen line and the school's circular).
 */
import type { ReactNode } from 'react'
import { Check, CircleAlert, Users } from 'lucide-react'
import { ChoiceMenu, Sheet, SchoolCrest, type SchoolPaperBrand, useBreakpoint } from '@edforge/ui'
import { cn, focusRing } from '@edforge/ui'

export interface ChipChoice<T extends string> {
  id: T
  label: string
}

/** One choice of a few, as chips (role radiogroup). `onPress` also runs when a chosen chip is pressed again, to change its pick. */
export function Chips<T extends string>({
  label,
  choices,
  value,
  onPress,
}: {
  label: string
  choices: readonly ChipChoice<T>[]
  value: T
  onPress: (id: T, el: HTMLButtonElement) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {choices.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={c.id === value}
          onClick={(e) => onPress(c.id, e.currentTarget)}
          className={cn(
            'ef-press inline-flex min-h-9 items-center rounded-full border-0 px-3.5 py-1.5 text-sm leading-5 font-medium phone:min-h-11 md:touch:min-h-11',
            c.id === value ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]',
            focusRing,
          )}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}

/** The families picked so far, with Change; red when it reaches too many. */
export function PickedFamilies({ name, line, bad, onChange }: { name: string; line: string; bad?: boolean; onChange: (el: HTMLButtonElement) => void }) {
  const Icon = bad ? CircleAlert : Users
  return (
    <div
      className={cn(
        'mt-2.5 flex items-center gap-3 rounded-[var(--radius-md)] px-3.5 py-3',
        bad ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
      )}
    >
      <Icon aria-hidden="true" className="h-5 w-5 flex-none" strokeWidth={1.75} />
      <span className="min-w-0 flex-1 text-phone-subhead leading-5.5">
        <b className="font-semibold">{name}</b>
        <small className="block text-phone-footnote leading-4.5">{line}</small>
      </span>
      <button type="button" className="ef-btn plain" onClick={(e) => onChange(e.currentTarget)}>
        Change
      </button>
    </div>
  )
}

/** The acknowledge question as a switch row under a hairline. */
export function AckSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <div className="mt-3.5 flex items-center justify-between gap-3 border-t-[0.5px] border-[rgb(var(--separator))] pt-3 text-phone-subhead leading-5.5">
      <span>
        Ask readers to acknowledge
        <small className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">They tap Acknowledge, and you see who did.</small>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Ask readers to acknowledge"
        onClick={onToggle}
        className={cn(
          'relative h-6.5 w-11 flex-none cursor-pointer rounded-full border-0 p-0 transition-colors',
          "after:absolute after:top-0.75 after:left-0.75 after:h-5 after:w-5 after:rounded-full after:bg-[rgb(var(--background-secondary))] after:shadow-[var(--shadow-raised)] after:transition-[left] after:content-['']",
          on ? 'bg-[rgb(var(--tint))] after:left-5.25' : 'bg-[rgb(var(--track))]',
          focusRing,
        )}
      />
    </div>
  )
}

export interface MenuChoice {
  id: string
  label: string
  line?: string
}

/**
 * Pick several (grades, classrooms, tags, saved groups): the glass menu with a
 * check beside the chip on a desktop and an iPad, the phone sheet on a phone.
 */
export function PickMenu({
  anchor,
  label,
  choices,
  picked,
  onPick,
  onClose,
}: {
  anchor: HTMLElement | null
  label: string
  choices: readonly MenuChoice[]
  picked: readonly string[]
  onPick: (ids: string[]) => void
  onClose: () => void
}) {
  const phone = useBreakpoint() === 'phone'
  const toggle = (id: string) => onPick(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  if (!phone) return <ChoiceMenu anchor={anchor} label={label} items={choices} picked={picked} onChoose={toggle} onClose={onClose} />
  return (
    <Sheet
      open
      onClose={onClose}
      title={label}
      footer={
        <button type="button" className="ef-btn filled w-full" onClick={onClose}>
          Done
        </button>
      }
    >
      <div role="group" aria-label={label} className="flex flex-col">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            role="menuitemcheckbox"
            aria-checked={picked.includes(c.id)}
            onClick={() => toggle(c.id)}
            className="flex min-h-11 items-start gap-2 border-0 bg-transparent px-1 py-2.5 text-left text-phone-body leading-5.5 text-[rgb(var(--text-primary))]"
          >
            <span aria-hidden="true" className="grid h-5.5 w-5.5 flex-none place-items-center text-[rgb(var(--tint))]">
              {picked.includes(c.id) ? <Check className="h-4.5 w-4.5" strokeWidth={2.25} /> : null}
            </span>
            <span className="flex min-w-0 flex-col">
              {c.label}
              {c.line ? <small className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{c.line}</small> : null}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

export interface Brand {
  brand: SchoolPaperBrand
  name: string
  motto: string
  address: string
}

/** The lock-screen line a family sees: the crest, the school, when, and the title in bold. */
export function PushLine({ school, when, title }: { school: Brand; when: string; title: string }) {
  return (
    <div
      aria-label="Lock screen notification"
      className="mb-3.5 flex items-start gap-2.5 rounded-[1.125rem] bg-[rgb(var(--background-secondary))] px-3 py-2.5 shadow-[var(--shadow-raised)] dark:border-[0.5px] dark:border-[rgb(var(--separator))] dark:shadow-none"
    >
      <span className="flex flex-none leading-none">
        <SchoolCrest brand={school.brand} size={28} label={`${school.name} logo`} />
      </span>
      <div className="min-w-0 flex-1 text-phone-footnote leading-4.5">
        <p className="m-0 flex gap-2 leading-4.5 text-[rgb(var(--text-secondary))]">
          <span>{school.name}</span>
          <time className="ml-auto">{when}</time>
        </p>
        <p className="m-0 leading-4.5">
          <b className="font-semibold">{title}</b>
        </p>
      </div>
    </div>
  )
}

/** The gray Acknowledge families will tap, under the circular (not a control here). */
export function AckPreview() {
  return (
    <div
      aria-hidden="true"
      className="mt-3 rounded-xl bg-[rgb(var(--background-tertiary))] py-2.75 text-center text-sm leading-5.5 font-semibold text-[rgb(var(--text-secondary))]"
    >
      Acknowledge
    </div>
  )
}

export function SideLabel({ children }: { children: ReactNode }) {
  return <p className="mb-2.5 flex items-center gap-1.5 text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-secondary))]">{children}</p>
}
