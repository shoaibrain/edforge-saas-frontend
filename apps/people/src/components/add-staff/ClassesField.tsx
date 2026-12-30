/**
 * The classes a new teacher takes, as drawn on Add staff: one chip per class,
 * saying who teaches it now, and a note that it moves when saved.
 * Nothing is saved here; the page moves each class after the staff record
 * exists.
 */
import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { NativeSelect } from '@edforge/ui/forms'
import { classLabelOf } from '../../lib/people/staff-directory'
import type { SectionLite } from '../../lib/people/types'
import { ChoiceChip } from '../people-ui/choices'
import { SOFT } from '../people-ui/tones'
import { cn } from '@edforge/ui'

/** "11 B", or "11 B · Physics" when more than one class of the school reads the same. */
export function classNames(sections: readonly SectionLite[]): Map<string, string> {
  const shared = new Map<string, number>()
  for (const s of sections) shared.set(classLabelOf(s), (shared.get(classLabelOf(s)) ?? 0) + 1)
  return new Map(
    sections.map((s) => {
      const label = classLabelOf(s)
      return [s.sectionId, (shared.get(label) ?? 0) > 1 && s.courseName && s.courseName !== label ? `${label} · ${s.courseName}` : label]
    }),
  )
}

interface Props {
  sections: readonly SectionLite[]
  picked: readonly string[]
  onChange: (picked: string[]) => void
  teacherName: (staffId: string) => string | undefined
  /** The joiner's first name, for the note under the chips. */
  name: string
}

export function ClassesField({ sections, picked, onChange, teacherName, name }: Props) {
  const { t } = useTranslation('people')
  const [adding, setAdding] = useState(false)
  const names = classNames(sections)
  const chosen = picked.map((id) => sections.find((s) => s.sectionId === id)).filter((s): s is SectionLite => !!s)
  const rest = sections.filter((s) => !picked.includes(s.sectionId))

  const notes = chosen.flatMap((s) => {
    const from = s.primaryTeacherId ? teacherName(s.primaryTeacherId) : undefined
    if (!from) return []
    const keeps = sections.filter((x) => x.primaryTeacherId === s.primaryTeacherId && !picked.includes(x.sectionId)).map((x) => names.get(x.sectionId))
    return [
      keeps.length > 0 ? t('addStaff.classes.keeps', { teacher: from, classes: keeps.join(', ') }) : '',
      t('addStaff.classes.moves', { class: names.get(s.sectionId), name: name || t('addStaff.classes.them') }),
    ].filter(Boolean)
  })

  return (
    <div className="flex flex-col gap-1.5">
      <span id="add-classes" className="text-sm font-medium text-[rgb(var(--text-primary))]">
        {t('addStaff.job.classrooms')} <span className="font-normal text-[rgb(var(--text-tertiary))]">{t('addStaff.classes.canWait')}</span>
      </span>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby="add-classes">
        {chosen.map((s) => {
          const now = s.primaryTeacherId ? teacherName(s.primaryTeacherId) : undefined
          return (
            <ChoiceChip key={s.sectionId} role="checkbox" on tone="neutral" icon={<Check />} onClick={() => onChange(picked.filter((id) => id !== s.sectionId))}>
              {names.get(s.sectionId)}
              {now && <span className="ml-1.5 text-xs font-normal text-[rgb(var(--text-secondary))]">{t('addStaff.classes.teachesNow', { teacher: now })}</span>}
            </ChoiceChip>
          )
        })}
        {rest.length > 0 && !adding && (
          <button type="button" onClick={() => setAdding(true)} className={cn('inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]', SOFT.neutral)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('addStaff.classes.add')}
          </button>
        )}
      </div>
      {adding && (
        <NativeSelect
          label={t('addStaff.classes.add')}
          optionalText=""
          controlId="add-class"
          placeholder={t('addStaff.classes.pick')}
          value={null}
          options={rest.map((s) => ({ value: s.sectionId, label: names.get(s.sectionId) ?? s.sectionId }))}
          onChange={(v) => {
            if (v) onChange([...picked, v])
            setAdding(false)
          }}
        />
      )}
      {notes.length > 0 && <p className="text-xs leading-5 text-[rgb(var(--text-secondary))]">{[...new Set(notes)].join(' ')}</p>}
    </div>
  )
}
