/**
 * The classes a new teacher takes, as drawn on Add staff: one chip per class
 * picked, saying who teaches it now, and a note that it moves. Nothing is
 * saved here; the page moves each class after the staff record exists.
 */
import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { NativeSelect } from '@edforge/ui/forms'
import { classLabelOf } from '../../lib/people/staff-directory'
import type { SectionLite } from '../../lib/people/types'
import { classNames, classesFor } from './drawn-job'

interface Props {
  /** Every class of the school this year. */
  sections: readonly SectionLite[]
  subject: string
  picked: readonly string[]
  onChange: (picked: string[]) => void
  teacherName: (staffId: string) => string | undefined
  /** The joiner's first name, for the note under the chips. */
  name: string
}

export function ClassesField({ sections, subject, picked, onChange, teacherName, name }: Props) {
  const { t } = useTranslation('people')
  const [adding, setAdding] = useState(false)
  const offered = classesFor(sections, subject)
  const names = classNames(offered)
  const chosen = picked.map((id) => sections.find((s) => s.sectionId === id)).filter((s): s is SectionLite => !!s)
  const label = (s: SectionLite) => names.get(s.sectionId) ?? classLabelOf(s)
  const rest = offered.filter((s) => !picked.includes(s.sectionId))

  const notes = chosen.flatMap((s) => {
    const from = s.primaryTeacherId ? teacherName(s.primaryTeacherId) : undefined
    if (!from) return []
    const keeps = [...new Set(sections.filter((x) => x.primaryTeacherId === s.primaryTeacherId && !picked.includes(x.sectionId)).map(classLabelOf))]
    return [
      keeps.length > 0 ? t('addStaff.drawn.classes.keeps', { teacher: from, classes: keeps.join(', ') }) : '',
      t('addStaff.drawn.classes.moves', { class: label(s), name: name || t('addStaff.drawn.them') }),
    ].filter(Boolean)
  })

  return (
    <div className="mt-4 flex flex-col gap-1.5">
      <span id="add-classes" className="ef-fld-label">
        {t('addStaff.drawn.classes.label')} <span className="opt">{t('addStaff.drawn.classes.canWait')}</span>
      </span>
      <div className="ef-chips" role="group" aria-labelledby="add-classes">
        {chosen.map((s) => {
          const now = s.primaryTeacherId ? teacherName(s.primaryTeacherId) : undefined
          return (
            <button
              key={s.sectionId}
              type="button"
              // The drawing's chip is a plain button; its state is said without changing its name.
              aria-description={t('addStaff.drawn.classes.chosen')}
              className="ef-chip bg-[rgb(var(--tint-soft))]! text-[rgb(var(--tint-ink))]!"
              onClick={() => onChange(picked.filter((id) => id !== s.sectionId))}
            >
              <Check aria-hidden="true" />
              {label(s)}
              {now ? <small>{t('addStaff.drawn.classes.teachesNow', { teacher: now })}</small> : null}
            </button>
          )
        })}
        {rest.length > 0 ? (
          <button type="button" className="ef-chip" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
            <Plus aria-hidden="true" />
            {t('addStaff.drawn.classes.add')}
          </button>
        ) : null}
      </div>
      {adding && rest.length > 0 ? (
        <NativeSelect
          label={t('addStaff.drawn.classes.pick')}
          optionalText=""
          controlId="add-class"
          placeholder={t('addStaff.drawn.classes.pick')}
          value={null}
          options={rest.map((s) => ({ value: s.sectionId, label: label(s) }))}
          onChange={(v) => {
            if (v) onChange([...picked, v])
            setAdding(false)
          }}
        />
      ) : null}
      {notes.length > 0 ? <p className="ef-fhelp mt-0">{[...new Set(notes)].join(' ')}</p> : null}
    </div>
  )
}
