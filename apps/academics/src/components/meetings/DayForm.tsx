/**
 * Set up or edit a meeting day: the title families see, the date, which
 * grades may book (none chosen = every grade) and a note to families.
 */
import { useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import { Button, Drawer, Field, Input, Textarea, cn, focusRing } from '@edforge/ui'
import { localDigits, schoolToday } from '@edforge/date-utils'
import type { CreatePtmDto } from '@aibrains/shared-types'
import { useSchoolProfile } from '../../hooks/useSchool'
import { useMeetingsText } from './meetingsText'
import { useCreateMeetingDay, useUpdateMeetingDay } from './useMeetings'
import type { Day } from './meetings-model'

const label = 'mb-1.5 block text-phone-footnote font-semibold text-[rgb(var(--text-primary))]'

export function DayForm({ schoolId, day, onDone, onClose }: { schoolId: string; day: Day | null; onDone: (day: Day) => void; onClose: () => void }) {
  const { m, date: longDate, lang, error } = useMeetingsText()
  const profile = useSchoolProfile(schoolId)
  const gradeChoices = (profile.data?.enabledGradeLevels as string[] | undefined) ?? []
  const [title, setTitle] = useState(day?.title ?? '')
  const [date, setDate] = useState(day?.date ?? schoolToday())
  const [grades, setGrades] = useState<string[]>(day?.gradeLevels ?? [])
  const [notes, setNotes] = useState(day?.notes ?? '')
  const create = useCreateMeetingDay(schoolId)
  const update = useUpdateMeetingDay(schoolId, day?.ptmId ?? '')
  const busy = create.isPending || update.isPending
  const failed = create.error ?? update.error
  const ready = title.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date) && !busy

  const body = (): CreatePtmDto => ({
    title: title.trim(),
    date,
    ...(notes.trim() && { notes: notes.trim() }),
    ...(grades.length && { gradeLevels: grades }),
    open: false,
  })
  const save = (openNow: boolean) => {
    if (!ready) return
    if (day) {
      update.mutate(
        { title: title.trim(), date, notes: notes.trim() || null, gradeLevels: grades.length ? grades : null, version: day.version },
        { onSuccess: onDone },
      )
    } else {
      create.mutate({ ...body(), open: openNow }, { onSuccess: onDone })
    }
  }
  const toggle = (g: string) => setGrades((list) => (list.includes(g) ? list.filter((x) => x !== g) : [...list, g]))
  const who = grades.length ? m('grades', { list: localDigits(grades.join(', '), lang) }) : m('form.everyone')

  return (
    <Drawer
      open
      onClose={onClose}
      title={day ? m('form.editTitle') : m('form.newTitle')}
      presentation="auto"
      size="md"
      footer={
        <div className="flex flex-col gap-3">
          {!day && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{m('form.sum', { who })}</p>}
          {failed && (
            <p role="alert" className="m-0 text-sm font-medium text-[rgb(var(--state-danger-fg))]">
              {error(failed)}
            </p>
          )}
          {day ? (
            <Button type="button" onClick={() => save(false)} disabled={!ready} isLoading={busy} className="w-full">
              {m('form.save')}
            </Button>
          ) : (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="ghost" onClick={() => save(false)} disabled={!ready}>
                {m('form.draft')}
              </Button>
              <Button type="button" onClick={() => save(true)} disabled={!ready} isLoading={busy}>
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                {m('form.openNow')}
              </Button>
            </div>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label={m('form.title')} required>
          <Input maxLength={150} value={title} placeholder={m('form.titlePlaceholder')} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={m('form.date')} required helperText={/^\d{4}-\d{2}-\d{2}$/.test(date) ? longDate(date) : undefined}>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {gradeChoices.length > 0 && (
          <div>
            <span id="ptm-grades" className={label}>
              {m('form.grades')}
            </span>
            <div role="group" aria-labelledby="ptm-grades" className="flex flex-wrap gap-1.5">
              {gradeChoices.map((g) => {
                const on = grades.includes(g)
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(g)}
                    className={cn(
                      'h-9 min-w-9 rounded-full border-0 px-3 text-sm font-medium',
                      on
                        ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1px_rgb(var(--tint)/0.4)]'
                        : 'bg-transparent text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]',
                      focusRing,
                    )}
                  >
                    {localDigits(g, lang)}
                  </button>
                )
              })}
            </div>
            <span className="mt-1.5 block text-xs text-[rgb(var(--text-secondary))]">{m('form.gradesHelp')}</span>
          </div>
        )}
        <Field label={m('form.notes')} optionalText={m('form.optional')}>
          <Textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Drawer>
  )
}
