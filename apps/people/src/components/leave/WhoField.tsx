/** Who the leave is for: a name typed and picked, then shown with their face until someone else is chosen. */
import { useId, useState, type Ref } from 'react'
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react'
import { X } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn, focusRing } from '@edforge/ui'
import type { PersonRow } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { FIELD } from './fields'

const BOX = 'w-full rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-sm leading-5.5 text-[rgb(var(--text-primary))] touch:text-base touch:leading-5.5'

export function WhoField({ people, person, loading, does, onChange, inputRef }: {
  people: readonly PersonRow[]
  person?: PersonRow
  loading: boolean
  /** What they do ("History"). */
  does: (person: PersonRow) => string
  onChange: (staffId: string | undefined) => void
  inputRef: Ref<HTMLInputElement>
}) {
  const { t } = useTranslation('people')
  const id = useId()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const found = q ? people.filter((p) => `${p.name} ${p.staff.staffUniqueId ?? ''}`.toLowerCase().includes(q)) : people
  const face = (p: PersonRow) => <StaffAvatar staffId={p.id} name={p.name} photoUrl={p.staff.photoUrl} size="xs" />
  // Two people of one name are told apart by their staff ID.
  const line = (p: PersonRow) => (p.sameName > 0 && p.staff.staffUniqueId ? `${does(p)} · ${p.staff.staffUniqueId}` : does(p))

  if (person) {
    return (
      <div className={FIELD} role="group" aria-labelledby={id}>
        <span id={id} className="ef-fld-label">{t('leaveBoard.record.who')}</span>
        <div className={cn(BOX, 'flex min-h-11 items-center gap-2 py-2')} data-clarity-mask="true">
          {face(person)}
          <span className="min-w-0 flex-1 truncate">
            {person.name} <span className="text-[rgb(var(--text-tertiary))]">· {line(person)}</span>
          </span>
          <button
            type="button"
            aria-label={t('leaveBoard.record.change')}
            onClick={() => onChange(undefined)}
            className={cn('relative grid h-6 w-6 flex-none place-items-center rounded-full border-0 bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] after:absolute after:-inset-2.5', focusRing)}
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className={FIELD}>
      <label htmlFor={id} className="ef-fld-label">{t('leaveBoard.record.who')}</label>
      <Combobox value={null} onChange={(next: string | null) => { setQuery(''); onChange(next ?? undefined) }}>
        <ComboboxInput
          ref={inputRef}
          id={id}
          autoFocus
          autoComplete="off"
          placeholder={t('leaveBoard.record.whoPh')}
          aria-describedby={`${id}-help`}
          onChange={(e) => setQuery(e.target.value)}
          data-clarity-mask="true"
          className={cn(BOX, 'min-h-18 py-3 placeholder:text-[rgb(var(--text-tertiary))] focus:border-transparent focus:outline-2 focus:outline-solid focus:outline-[rgb(var(--tint))]')}
        />
        <ComboboxOptions
          anchor="bottom start"
          data-clarity-mask="true"
          className="z-50 max-h-64 w-(--input-width) overflow-auto rounded-[var(--radius-md)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-1 shadow-popover [--anchor-gap:4px] focus:outline-none"
        >
          {found.length === 0 && <p role="status" className="m-0 px-3 py-2 text-sm text-[rgb(var(--text-secondary))]">{t(loading ? 'leaveBoard.record.whoLoading' : 'leaveBoard.record.whoNone')}</p>}
          {found.map((p) => (
            <ComboboxOption key={p.id} value={p.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-3 text-sm text-[rgb(var(--text-primary))] data-focus:bg-[rgb(var(--background-tertiary))] touch:text-base">
              {face(p)}
              <span className="min-w-0 truncate">
                {p.name} <span className="text-[rgb(var(--text-tertiary))]">· {line(p)}</span>
              </span>
            </ComboboxOption>
          ))}
        </ComboboxOptions>
      </Combobox>
      <span id={`${id}-help`} className="ef-fhelp m-0">{t('leaveBoard.record.whoHelp')}</span>
    </div>
  )
}
