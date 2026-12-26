/**
 * The school's absence note as families read it, and the one place it is
 * written. Saving the note approves it for the whole school.
 */
import { useState } from 'react'
import type { AbsenceTemplateDto } from '@aibrains/shared-types'
import { useRecipients, useSaveAbsenceNoteTemplate } from '@edforge/api-client/hooks'
import { Button, Textarea, cn } from '@edforge/ui'
import { Bubble, card, heading, quiet } from './parts'
import { DATE_SLOT, NAME_SLOT, fromEditable, renderNote, toEditable } from './model'

const STARTER = `${NAME_SLOT} was marked absent from school on ${DATE_SLOT}. If this is wrong, please call the school office.`

export function NotePanel({ schoolId, template, sends, sample, date }: {
  schoolId: string
  /** Null when the school has not written one. */
  template: AbsenceTemplateDto | null
  /** The office: it sends, so it may write the note. */
  sends: boolean
  /** The first absent child, to show the note as it will read. */
  sample: string
  date: string
}) {
  const save = useSaveAbsenceNoteTemplate(schoolId)
  // Who approved it, by name where the directory can be read.
  const staff = useRecipients(schoolId, { canRead: !!template })
  const by = staff.rows?.find((r) => r.party.id === template?.approvedBy)?.name
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const writing = sends && (editing || !template)
  const value = editing ? text : template ? toEditable(template.body) : text || STARTER

  if (writing) {
    const complete = value.includes(NAME_SLOT) && value.includes(DATE_SLOT)
    return (
      <section aria-label="The school’s absence note" className={cn(card, 'p-5')}>
        <h2 className={heading}>{template ? 'Change the school’s absence note' : 'Write the school’s absence note first'}</h2>
        <p className={cn('mb-3 mt-1', quiet)}>Every absent child’s family gets these same words. Saving the note approves it for the whole school.</p>
        <label htmlFor="absence-note" className="mb-1.5 block text-phone-footnote font-semibold text-text-secondary">The note</label>
        <Textarea
          id="absence-note"
          rows={5}
          value={value}
          onChange={(e) => {
            setText(e.target.value)
            setEditing(true)
          }}
        />
        <p className={cn('mt-2', quiet)}>{`${NAME_SLOT} and ${DATE_SLOT} fill in for each family.`}</p>
        {!complete && <p role="alert" className="mt-2 text-sm leading-5 text-state-danger-fg">{`Keep both ${NAME_SLOT} and ${DATE_SLOT} in the note.`}</p>}
        {save.isError && <p role="alert" className="mt-2 text-sm leading-5 text-state-danger-fg">Couldn’t save the note. Nothing changed.</p>}
        <div className="mt-3.5 flex flex-wrap gap-2">
          <Button
            variant="filled"
            disabled={!complete || save.isPending}
            onClick={() =>
              save.mutate({ language: template?.language ?? 'en', body: fromEditable(value) }, { onSuccess: () => setEditing(false) })
            }
          >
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
      {sends && (
        <>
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
          <ol className={cn('list-decimal mt-2.5 border-t-[0.5px] border-separator ps-5 pt-3 [&>li+li]:mt-1.5', quiet)}>
            <li>Each family goes on your text queue about two minutes after you put them there.</li>
            <li>From the queue you open the text to one family at a time and press send there.</li>
            <li>EdForge sees only that you opened it, never whether it arrived.</li>
          </ol>
        </>
      )}
    </section>
  )
}
