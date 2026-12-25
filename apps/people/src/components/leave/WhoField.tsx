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
  // The first match is what Enter takes; it is only drawn as chosen once someone moves through the list.
  const [moved, setMoved] = useState(false)
  const q = query.trim().toLowerCase()
  const starts = (text?: string) => !!text && ` ${text.toLowerCase()}`.includes(` ${q}`)
  const found = q ? people.filter((p) => starts(p.name) || starts(p.staff.staffUniqueId)) : []
  const face = (p: PersonRow) => <StaffAvatar decorative staffId={p.id} name={p.name} photoUrl={p.staff.photoUrl} size="xs" />
  // Two people of one name are told apart by their staff ID.
  const line = (p: PersonRow) => (p.sameName > 0 && p.staff.staffUniqueId ? `${does(p)} · ${p.staff.staffUniqueId}` : does(p))

  // The list says where someone works, and two of one name also by their staff ID.
  const group = (p: PersonRow) => {
    const where = p.staff.departmentName?.trim() || does(p)
    return p.sameName > 0 && p.staff.staffUniqueId ? `${where} · ${p.staff.staffUniqueId}` : where
  }

  if (person) {
    return (
      <div className={FIELD} role="group" aria-labelledby={id}>
        <label id={id} className="ef-fld-label">{t('leaveBoard.record.who')}</label>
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
            <X aria-hidden="true" className="h-4 w-4 stroke-[2.25]" />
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
          onChange={(e) => { setQuery(e.target.value); setMoved(false) }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setMoved(true) }}
          data-clarity-mask="true"
          className={cn(BOX, 'min-h-10 py-2 touch:min-h-11 touch:py-2.5 placeholder:text-[rgb(var(--text-tertiary))] focus:border-transparent focus:outline-2 focus:outline-solid focus:outline-[rgb(var(--tint))]')}
        />
        {q && found.length === 0 && <p role="status" className="m-0 text-sm leading-5.5 text-[rgb(var(--text-secondary))]">{t(loading ? 'leaveBoard.record.whoLoading' : 'leaveBoard.record.whoNone')}</p>}
        {found.length > 0 && (
          <ComboboxOptions static aria-label={t('leaveBoard.record.whoMatches')} className="mt-2 overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))] outline-none" modal={false}>
            {found.map((p) => (
              <ComboboxOption key={p.id} value={p.id} as="button" type="button" data-clarity-mask="true" className={cn('flex min-h-12 w-full items-center gap-3 border-0 bg-transparent px-4 py-2 text-left text-inherit hover:bg-[rgb(var(--background-tertiary)/0.5)]', moved && 'data-focus:bg-[rgb(var(--background-tertiary)/0.5)]')}>
                {face(p)}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-phone-subhead leading-5.5 font-medium">{p.name}</span>
                  <span className="block truncate text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{group(p)}</span>
                </span>
              </ComboboxOption>
            ))}
          </ComboboxOptions>
        )}
      </Combobox>
      <span id={`${id}-help`} className="ef-fhelp m-0">{t('leaveBoard.record.whoHelp')}</span>
    </div>
  )
}
