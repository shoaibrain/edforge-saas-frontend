import { useEffect, useId, useState } from 'react'
import { Check } from 'lucide-react'
import { Button, ChoiceChips, Field, Modal, Segmented, Textarea } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'

/** The reasons a mark can carry, stored as the record's excuseReason. */
export const ABSENT_REASONS = ['sick', 'appointment', 'family', 'other'] as const
export const LATE_REASONS = ['bus', 'appointment', 'family', 'other'] as const

export interface ReasonAnswer {
  reason: string
  excused: boolean
  note: string
}

/**
 * Add reason (rollcall `reason`): why the student is absent or late, whether an absence is excused,
 * and an optional note. Parents see the reason with the mark. A late mark has no excused flag on the
 * record, so it asks only the reason and the note.
 */
export function ReasonSheet({
  open,
  name,
  late,
  mark,
  initial,
  sheet,
  onSave,
  onClose,
}: {
  open: boolean
  name: string
  late: boolean
  /** "Absent" or "Late · 9:36 AM", as the saved row says it. */
  mark: string
  initial: ReasonAnswer
  sheet: boolean
  onSave: (answer: ReasonAnswer) => void
  onClose: () => void
}) {
  const { t } = useAcademicsI18n()
  const noteId = useId()
  const [answer, setAnswer] = useState(initial)
  // Filled when the sheet opens: a re-read of the roll must not wipe what is being typed.
  useEffect(() => {
    if (open) setAnswer(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  // The chosen chip carries a check, as the frame draws it.
  const options = (late ? LATE_REASONS : ABSENT_REASONS).map((value) => ({
    value,
    label: (
      <>
        {answer.reason === value && <Check aria-hidden="true" className="h-4 w-4" />}
        {t(`takeAttendance.reason.${value}`)}
      </>
    ),
  }))
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t(late ? 'takeAttendance.reason.whyLate' : 'takeAttendance.reason.whyAbsent', { name })}
      description={t('takeAttendance.reason.parentsSee', { mark })}
      presentation={sheet ? 'sheet' : 'dialog'}
      size="md"
      showCloseButton={false}
      // The frame draws no rule under the title.
      className="[&_.border-b]:border-b-0 [&_h2]:ef-display"
    >
      <div className="flex flex-col gap-3">
        <ChoiceChips aria-label={t('takeAttendance.reason.label')} options={options} className="gap-1.5" value={answer.reason} onChange={(reason) => setAnswer((a) => ({ ...a, reason }))} />
        {!late && (
          <Segmented
            pressed
            className="flex w-full *:flex-1"
            aria-label={t('takeAttendance.reason.countsAs')}
            options={[
              { value: 'yes', label: t('takeAttendance.reason.excused') },
              { value: 'no', label: t('takeAttendance.reason.notExcused') },
            ]}
            value={answer.excused ? 'yes' : 'no'}
            onChange={(v) => setAnswer((a) => ({ ...a, excused: v === 'yes' }))}
          />
        )}
        <Field label={t('takeAttendance.reason.note')} controlId={noteId} optionalText="">
          <Textarea id={noteId} rows={2} className="h-11 min-h-0 resize-none py-0.5 leading-5" value={answer.note} onChange={(e) => setAnswer((a) => ({ ...a, note: e.target.value }))} />
        </Field>
      </div>
      <div className="mt-1 flex justify-end gap-2">
        <Button variant="gray" onClick={onClose}>
          {t('takeAttendance.cancel')}
        </Button>
        <Button variant="filled" disabled={!answer.reason} onClick={() => onSave(answer)}>
          {t('takeAttendance.reason.save')}
        </Button>
      </div>
    </Modal>
  )
}
