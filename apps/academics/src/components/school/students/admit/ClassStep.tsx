/**
 * Step 3: the grade, which follows from the last grade passed, and the section,
 * chosen by the office with its homeroom teacher, seats and room in view. The
 * sections that keep the daily register are offered; where a school has set
 * none, its classes are.
 */
import { Button, NativeSelect, Avatar, cn, focusRing } from '@edforge/ui'
import { AlertTriangle } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { gradeName } from '../../curriculum/labels'
import type { AdmitForm } from './useAdmitDraft'
import { Field, Grid } from './fields'
import { classCode } from './classes'

export function ClassStep({ form, grades, sections, seatsFailed, onRetrySeats }: { form: AdmitForm; grades: readonly string[]; sections: readonly SectionResponseDto[]; seatsFailed: boolean; onRetrySeats: () => void }) {
  const { t } = useAcademicsI18n()
  const { draft, set, sectionId, setSectionId } = form
  const next = draft.lastGradePassed ? grades[grades.indexOf(draft.lastGradePassed) + 1] : undefined
  return (
    <>
      <Grid>
        <Field label={t('school.students.admit.grade')} error={form.fieldErrors.gradeLevel} hint={next && draft.gradeLevel === next ? t('school.students.admit.nextAfter', { grade: gradeName(draft.lastGradePassed, t) }) : undefined}>
          <NativeSelect value={draft.gradeLevel} onChange={(v) => { set({ gradeLevel: v ?? '' }); setSectionId(null) }} placeholder={t('school.students.admit.choose')} aria-label={t('school.students.admit.grade')} options={grades.map((g) => ({ value: g, label: gradeName(g, t) }))} />
        </Field>
      </Grid>
      {draft.gradeLevel && seatsFailed && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="h-4 w-4 flex-none" aria-hidden="true" />
          <span className="min-w-0 flex-1">{t('school.students.admit.seatsFailed', { grade: gradeName(draft.gradeLevel, t) })}</span>
          <Button size="sm" variant="plain" onClick={onRetrySeats}>{t('school.students.admit.tryAgain')}</Button>
        </div>
      )}
      {draft.gradeLevel && !seatsFailed && sections.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span id="admit-section" className="text-phone-footnote leading-4.5 font-semibold text-[rgb(var(--text-primary))]">{t('school.students.admit.section')}</span>
          <div role="group" aria-labelledby="admit-section" className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {sections.map((s) => {
              const on = sectionId === s.sectionId
              const teacher = s.primaryTeacherName
              // Some schools name the room "Room 107"; the line says the word once.
              const room = (s.locationRoomNumber ?? s.roomNumber)?.replace(/^room\s+/i, '')
              return (
                <button
                  key={s.sectionId}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSectionId(s.sectionId)}
                  className={cn('ef-press flex items-center gap-3 rounded-[var(--radius-lg)] border p-4 text-left', on ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))]' : 'border-[rgb(var(--separator))]', focusRing)}
                >
                  <span className="w-12 flex-none text-lg font-bold tabular-nums text-[rgb(var(--text-primary))]">{classCode(s)}</span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      {teacher && <Avatar personKind="staff" name={teacher} size="sm" />}
                      <b className="truncate text-phone-footnote leading-4.5 text-[rgb(var(--text-primary))]">{teacher ?? t('school.students.admit.noTeacher')}</b>
                    </span>
                    <span className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                      {[s.maxEnrollment ? t('school.students.admit.seats', { taken: s.currentEnrollment ?? 0, cap: s.maxEnrollment }) : null, room ? t('school.students.admit.room', { room }) : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}
