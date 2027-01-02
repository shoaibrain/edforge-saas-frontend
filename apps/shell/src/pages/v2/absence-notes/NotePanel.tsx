/**
 * The school's absence note as families read it, and the one place it is
 * written. Saving the note approves it for the whole school.
 */
import { useLayoutEffect, useRef, useState } from 'react'
import type { AbsenceTemplateDto } from '@aibrains/shared-types'
import { useRecipients, useSaveAbsenceNoteTemplate } from '@edforge/api-client/hooks'
import { Check } from 'lucide-react'
import { Button, cn, focusRing } from '@edforge/ui'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { Bubble, card, heading, mainButton, quiet } from './parts'
import { DATE_SLOT, NAME_SLOT, fromEditable, renderNote, toEditable } from './model'

const starter = (school: string) => `${NAME_SLOT} was marked absent at ${school} on ${DATE_SLOT}. If this is wrong, please call the school office.`

export function NotePanel({ schoolId, template, sends, writes, sample, date }: {
  schoolId: string
  /** Null when the school has not written one. */
  template: AbsenceTemplateDto | null
  /** The office: the note is shown as it reads in its texts. */
  sends: boolean
  /** May write, change and approve the note. */
  writes: boolean
  /** The first absent child, to show the note as it will read. */
  sample: string
  date: string
}) {
  const save = useSaveAbsenceNoteTemplate(schoolId)
  const school = useSchoolChoices().activeSchool?.name ?? 'school'
  // Who approved it, by name where the directory can be read.
  const staff = useRecipients(schoolId, { canRead: !!template })
  const by = staff.rows?.find((r) => r.party.id === template?.approvedBy)?.name
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const writing = writes && (editing || !template)
  const value = editing ? text : template ? toEditable(template.body) : text || starter(school)

  if (writing) {
    const complete = value.includes(NAME_SLOT) && value.includes(DATE_SLOT)
    return (
      <section aria-label="The school’s absence note" className={cn(card, 'p-5')}>
        <h2 className={heading}>{template ? 'Change the school’s absence note' : 'Write the school’s absence note first'}</h2>
        <p className={cn('mb-3 mt-1', quiet)}>Every absent child’s family gets these same words. Saving the note approves it for the whole school.</p>
        <label className="block">
          <span id="absence-note-label" className="mb-2.5 block text-phone-footnote font-semibold leading-4.5 text-text-secondary">The note</span>
          <NoteField
            key={editing ? 'editing' : school}
            value={value}
            onChange={(next) => {
              setText(next)
              setEditing(true)
            }}
          />
        </label>
        <p className="m-0 mt-3.5 text-phone-footnote leading-[1.7] text-text-secondary">The child’s first name and the date fill in for each family.</p>
        {!complete && <p role="alert" className="mt-2 text-sm leading-5 text-state-danger-fg">{`Keep both ${NAME_SLOT} and ${DATE_SLOT} in the note.`}</p>}
        {save.isError && <p role="alert" className="mt-2 text-sm leading-5 text-state-danger-fg">Couldn’t save the note. Nothing changed.</p>}
        <div className="mt-3.5 flex flex-wrap gap-2">
          <Button
            variant="filled"
            className={mainButton}
            disabled={!complete || save.isPending}
            onClick={() =>
              save.mutate({ language: template?.language ?? 'en', body: fromEditable(value) }, { onSuccess: () => setEditing(false) })
            }
          >
            <Check aria-hidden="true" />
            Approve this note
          </Button>
          {template && (
            <Button variant="plain" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          )}
        </div>
      </section>
    )
  }

  if (!template) return null
  const approved = new Date(template.approvedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return (
    <section aria-label="The note families get" className={cn(card, 'p-5 lg:sticky lg:top-18')}>
      <h2 className={heading}>{sends ? 'The note, as it reads in your texts' : 'The note families get'}</h2>
      <Bubble title="Absent today" body={renderNote(template.body, sample, date)} />
      <p className={cn('mb-3', quiet)}>{sample ? `Shown for ${sample}. Each family sees their own child’s name.` : 'Each family sees their own child’s name.'}</p>
      <p className={cn('mb-0.5', quiet)}>{by ? `Approved by ${by} on ${approved}` : `Approved on ${approved}`}</p>
      {writes && (
          <Button
            variant="plain"
            className="-ms-3 touch:text-base touch:leading-5.5"
            onClick={() => {
              setText(toEditable(template.body))
              setEditing(true)
            }}
          >
            Change the note
          </Button>
      )}
      {sends && (
          <ol className={cn('list-decimal mt-2.5 border-t-[0.5px] border-separator ps-5 pt-3 [&>li+li]:mt-1.5', quiet)}>
            <li>Each family goes on your text queue about two minutes after you put them there.</li>
            <li>From the queue you open the text to one family at a time and press send there.</li>
            <li>EdForge sees only that you opened it, never whether it arrived.</li>
          </ol>
      )}
    </section>
  )
}

const TOKENS: Record<string, string> = { [NAME_SLOT]: 'first name', [DATE_SLOT]: 'date' }

/** The note's text, with each filled-in part drawn as a token that is typed around, never into. */
function NoteField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  // Written once for this field: React must not redraw what the person is typing.
  const first = useRef(value)
  useLayoutEffect(() => {
    box.current?.replaceChildren(
      ...first.current.split(/(\[first name\]|\[date\])/).filter(Boolean).map((part) => {
        if (!TOKENS[part]) return document.createTextNode(part)
        const token = document.createElement('span')
        token.className = 'inline-block rounded-full bg-[rgb(var(--tint-soft))] px-2 text-sm leading-5.5 text-[rgb(var(--tint-ink))]'
        token.contentEditable = 'false'
        token.dataset.slot = part
        token.textContent = TOKENS[part]
        return token
      }),
    )
  }, [])
  return (
    <div
      ref={box}
      role="textbox"
      aria-multiline="true"
      aria-labelledby="absence-note-label"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      tabIndex={0}
      onInput={() => onChange([...box.current!.childNodes].map((n) => (n instanceof HTMLElement && n.dataset.slot) || n.textContent).join(''))}
      className={cn('min-h-30 lg:min-h-0 lg:text-sm lg:leading-[1.7] lg:touch:min-h-30 lg:touch:text-base lg:touch:leading-6 whitespace-pre-wrap rounded-[var(--radius-sm)] border border-solid border-[rgb(var(--border-primary))] bg-background-secondary px-3 py-2.5 text-base leading-6 text-text-primary', focusRing)}
    />
  )
}
