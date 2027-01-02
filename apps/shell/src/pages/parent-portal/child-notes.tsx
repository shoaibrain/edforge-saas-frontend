import { Navigate } from '@tanstack/react-router'
import { Check, CircleAlert, HeartPulse, MessageCircle, ShieldCheck } from 'lucide-react'
import { addIsoDays, formatSchoolDate, formatSchoolTime, localDigits, schoolDayOf, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, PageSchoolLine, Skeleton, useOnlineStatus } from '@edforge/ui'
import { useDockPlace } from '@edforge/config/dock-place'
import { useSettings } from '../../lib/shell-context'
import { useChildNotes, useReadNote, type ChildNote } from '../../hooks/useChildNotes'
import type { ChildProfile } from '../../hooks/useParentChildren'

/** "today, 10:48 AM", "yesterday, 2:05 PM", "Jan 14, 4:30 PM"; with `weekday`, "Tuesday, Feb 9, 1:20 PM". */
export function useNoteTime() {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const timeZone = useSettings()?.timezone
  const today = useSchoolToday()
  return (at: string, weekday?: boolean) => {
    const day = schoolDayOf(at, timeZone) ?? ''
    const time = formatSchoolTime(at, { timeZone, language })
    if (weekday) return `${formatSchoolDate(day, 'weekday', { language }).split(',')[0]}, ${formatSchoolDate(day, 'monthDay', { language })}, ${time}`
    if (day === today) return `${t('child.notes.today')}, ${time}`
    if (day === addIsoDays(today, -1)) return `${t('child.notes.yesterday')}, ${time}`
    return `${formatSchoolDate(day, 'monthDay', { language })}, ${time}`
  }
}

/** The line under "Notes from school" on the child's page. Never the last date while a read has failed. */
export function useNotesLine(notes: ReturnType<typeof useChildNotes>) {
  const { t, i18n } = useTranslation('portal')
  const language = i18n.language
  const timeZone = useSettings()?.timezone
  if (notes.failed.length > 0) return t('child.notes.unchecked')
  if (notes.loading) return undefined
  if (notes.unread.length > 0) return t('child.notes.toRead', { n: localDigits(String(notes.unread.length), language) })
  const last = notes.notes[0]
  return last && t('child.notes.last', { day: formatSchoolDate(schoolDayOf(last.at, timeZone), 'monthDay', { language }) })
}

function Note({ studentId, note }: { studentId: string; note: ChildNote }) {
  const { t } = useTranslation('portal')
  const when = useNoteTime()
  const online = useOnlineStatus()
  const read = useReadNote(studentId, note)
  const Icon = note.kind === 'health' ? HeartPulse : ShieldCheck
  return (
    <article className="rounded-2xl bg-[rgb(var(--background-secondary))] p-4.5">
      <div className="flex items-center gap-3">
        <Icon className="h-4.5 w-4.5 shrink-0 text-[rgb(var(--text-secondary))]" aria-hidden="true" />
        <div>
          <h2 className="m-0 text-base font-semibold leading-5.5 text-[rgb(var(--text-primary))]">{t(`child.notes.${note.kind}`)}</h2>
          <p className={/* allow-arbitrary-spacing: the record drawing's date under a note (record.js .nt-h p) */ "m-0 text-[13px] leading-4.5 text-[rgb(var(--text-secondary))]"}>{when(note.at, true)}</p>
        </div>
      </div>
      <p className="mb-3.5 mt-3 whitespace-pre-line text-base leading-6 text-[rgb(var(--text-primary))]" data-clarity-mask="true">{note.message}</p>
      {note.readAt ? (
        <p className="m-0 flex items-center gap-1.5 text-sm text-[rgb(var(--text-secondary))]">
          <Check className="h-4.5 w-4.5" aria-hidden="true" />
          {t('child.notes.read', { when: when(note.readAt) })}
        </p>
      ) : (
        <>
          {read.isError && (
            <p role="alert" className="mb-3 mt-0 flex items-center gap-1.5 text-sm text-[rgb(var(--state-danger-fg))]">
              <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t('child.notes.notSaved')}
            </p>
          )}
          <Button className="w-full lg:w-auto" disabled={!online || read.isPending} onClick={() => read.mutate()}>
            {t(read.isError ? 'child.retry' : 'child.notes.iveRead')}
          </Button>
        </>
      )}
    </article>
  )
}

export function NotesView({ child, teacher, write }: { child: ChildProfile; teacher?: string; write?: () => void }) {
  const { t } = useTranslation('portal')
  const notes = useChildNotes(child.studentId)
  const page = `/academics/students/${child.studentId}` as const
  useDockPlace({ shape: 'record', kind: 'Student', back: { label: `${child.firstName} ${child.lastName}`, href: page } })
  if (notes.off) return <Navigate to={page as never} replace />

  const empty = !notes.loading && notes.failed.length === 0 && notes.notes.length === 0
  return (
    <div data-page="family-child-notes" className="flex flex-col gap-4 px-4 pb-4 pt-2 sm:px-6 lg:px-8">
      <header>
        <h1 className="ef-display m-0 text-3xl font-[650] leading-9 text-[rgb(var(--text-primary))] touch:text-2xl touch:leading-7.5 phone:text-3xl phone:leading-9">{t('child.notes.title')}</h1>
        <PageSchoolLine className="phone:mt-4" />
      </header>
      {notes.failed.length > 0 && (
        <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-[rgb(var(--background-secondary))] p-4">
          <p className="m-0 flex gap-2 text-[rgb(var(--text-primary))]">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {t(notes.failed.length > 1 ? 'child.notes.failedAll' : `child.notes.failed_${notes.failed[0].kind}`)}
          </p>
          <Button variant="outline" onClick={() => notes.failed.forEach((p) => p.retry())}>{t('child.retry')}</Button>
        </div>
      )}
      <div className="grid max-w-180 gap-4 empty:hidden">
        {notes.notes.map((note) => <Note key={`${note.kind}-${note.id}`} studentId={child.studentId} note={note} />)}
        {notes.loading && <Skeleton className="h-40" />}
      </div>
      {empty && (
        <div className="py-8 text-center">
          <p className="m-0 font-semibold text-[rgb(var(--text-primary))]" data-clarity-mask="true">{t('child.notes.none', { name: child.firstName })}</p>
          <p className="m-0 mt-1 text-[rgb(var(--text-secondary))]" data-clarity-mask="true">{t('child.notes.noneHint', { name: child.firstName })}</p>
        </div>
      )}
      {write && teacher && notes.notes.length > 0 && (
        <Button variant="ghost" className="h-auto min-h-11 self-start whitespace-normal py-2 text-left text-[rgb(var(--tint))] phone:h-auto touch:h-auto" onClick={write}>
          <MessageCircle className="h-4.5 w-4.5" aria-hidden="true" />
          <span data-clarity-mask="true">{t('child.notes.message', { name: teacher })}</span>
        </Button>
      )}
    </div>
  )
}
