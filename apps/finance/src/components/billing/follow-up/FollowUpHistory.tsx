/**
 * What the school has recorded about this family: reminders sent and promises
 * made, with the state of each promise. Newest first.
 */
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { useCollectionNotes, useCreateCollectionNote } from '@edforge/finance-services'
import type { CollectionNote } from '@edforge/types'

export interface FollowUpHistoryProps {
  schoolId: string
  studentId: string
  dayLabel: (iso: string) => string
  money: (n: number) => string
  canEdit: boolean
}

export function FollowUpHistory({ schoolId, studentId, dayLabel, money, canEdit }: FollowUpHistoryProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`followUp.history.${key}`, o)
  const notes = useCollectionNotes(schoolId, studentId)
  const create = useCreateCollectionNote(schoolId)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)

  const rows: CollectionNote[] = [...(notes.data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const cancel = async (note: CollectionNote) => {
    setFailedId(null)
    setCancellingId(note.id)
    try {
      await create.mutateAsync({ kind: 'promise_cancelled', studentId, promiseId: note.id })
    } catch {
      setFailedId(note.id)
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-4">
      <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{k('title')}</h3>

      {notes.isLoading && <div className="h-4 w-2/3 animate-pulse rounded bg-[rgb(var(--background-secondary))]" aria-hidden="true" />}

      {notes.isError && (
        <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
          {k('loadFailed')}
        </p>
      )}

      {!notes.isLoading && !notes.isError && rows.length === 0 && <p className="text-sm text-[rgb(var(--text-secondary))]">{k('empty')}</p>}

      {!notes.isLoading &&
        !notes.isError &&
        rows.map((note) => {
          const pending = note.kind === 'promise' && note.promiseState === 'pending'
          return (
            <article key={note.id} className="space-y-1 border-t border-[rgb(var(--border-primary))] pt-3 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[rgb(var(--text-secondary))]">{dayLabel(note.createdAt.slice(0, 10))}</span>
                {note.kind === 'notice' && (
                  <span className="text-sm text-[rgb(var(--text-primary))]">
                    {k('notice', { channel: t(`followUp.channel.${note.channel ?? 'other'}`) })}
                  </span>
                )}
                {note.kind === 'promise' && (
                  <span className="text-sm text-[rgb(var(--text-primary))]">
                    {k('promise', {
                      amount: money(note.amount ?? 0),
                      date: dayLabel(note.promisedDate ?? ''),
                    })}
                  </span>
                )}
                {note.kind === 'promise_cancelled' && (
                  <span className="text-sm text-[rgb(var(--text-primary))]">{k('promise_cancelled')}</span>
                )}
                {note.kind === 'promise' && note.promiseState && (
                  <span className="rounded-full bg-[rgb(var(--background-secondary))] px-2 py-0.5 text-xs text-[rgb(var(--text-secondary))]">
                    {t(`followUp.promiseState.${note.promiseState}`)}
                  </span>
                )}
              </div>

              {note.text && <p className="text-sm text-[rgb(var(--text-secondary))]">{note.text}</p>}

              {note.createdByName && <p className="text-xs text-[rgb(var(--text-secondary))]">{k('by', { name: note.createdByName })}</p>}

              {pending && canEdit && (
                <div className="pt-1">
                  <Button className="min-h-11" variant="outline" onClick={() => void cancel(note)} disabled={cancellingId === note.id}>
                    {cancellingId === note.id && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                    {cancellingId === note.id ? k('cancelling') : k('cancelPromise')}
                  </Button>
                </div>
              )}

              {failedId === note.id && (
                <p role="alert" className="text-sm text-[rgb(var(--state-danger-fg))]">
                  {k('cancelFailed')}
                </p>
              )}
            </article>
          )
        })}
    </section>
  )
}
