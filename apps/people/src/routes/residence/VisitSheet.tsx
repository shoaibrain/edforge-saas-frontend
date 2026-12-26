/**
 * Write one visit: why, what was done and what happens next, with the family's
 * words shown exactly as they will be sent. An admin's day list has no reasons,
 * so opening a written visit reads it, and the server records that.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import {
  HEALTH_ACTIONS, HEALTH_NEXT, HEALTH_REASONS, useHealthVisit, useRecordVisit, useStudentList, useUpdateVisit,
  type HealthAction, type HealthNext, type HealthReason, type HealthVisitDetail, type HealthVisitSummary,
} from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolSettings } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, ChoiceChips, ErrorState, LoadingState, RecordGroup, RecordRow, SearchPill, Segmented, Sheet } from '@edforge/ui'
import { PlainInput } from '@edforge/ui/forms'
import { familyMessage, firstName, hasDetail } from '../../lib/care-transport/health-room'
import { clockLabel } from '../../lib/care-transport/pass-words'

interface VisitSheetProps {
  schoolId: string
  /** The visit being written; none for a new one. */
  visit?: HealthVisitSummary | HealthVisitDetail
  /** Who is in the room already, so a second visit is not opened for them. */
  open: readonly HealthVisitSummary[]
  onClose: () => void
}

export function VisitSheet({ schoolId, visit, open, onClose }: VisitSheetProps) {
  const { t } = useTranslation('people')
  const needsRead = !!visit && !hasDetail(visit)
  const read = useHealthVisit(schoolId, needsRead ? visit.visitId : undefined)
  const [picked, setPicked] = useState<{ studentId: string; name: string }>()

  const title = visit ? t('health.sheetNamed', { name: firstName(visit.studentName) }) : picked ? t('health.sheetNamed', { name: firstName(picked.name) }) : t('health.log')
  if (needsRead && !read.data) {
    return (
      <Sheet open onClose={onClose} title={title}>
        {read.state === 'loading' ? <LoadingState label={t('health.loading')} /> : <ErrorState title={t('health.visitError')} onRetry={() => void read.refetch()} />}
      </Sheet>
    )
  }
  if (!visit && !picked) {
    return (
      <Sheet open onClose={onClose} title={title} height="full">
        <Who schoolId={schoolId} open={open} onPick={setPicked} />
      </Sheet>
    )
  }
  const detail = visit && hasDetail(visit) ? visit : read.data
  return (
    <Form
      schoolId={schoolId}
      title={title}
      visit={visit}
      detail={detail}
      studentId={visit?.studentId ?? picked!.studentId}
      name={visit?.studentName ?? picked!.name}
      onClose={onClose}
    />
  )
}

function Who({ schoolId, open, onPick }: { schoolId: string; open: readonly HealthVisitSummary[]; onPick: (s: { studentId: string; name: string }) => void }) {
  const { t } = useTranslation('people')
  const [search, setSearch] = useState('')
  const found = useStudentList(schoolId, { search: search.trim() || undefined, limit: 20 })
  const here = new Set(open.map((v) => v.studentId))
  return (
    <div className="flex flex-col gap-2">
      <SearchPill value={search} onChange={setSearch} label={t('health.student')} placeholder={t('rooms.typeName')} />
      <RecordGroup aria-label={t('health.student')} className="mb-0">
        {found.rows.filter((s) => !here.has(s.studentId)).slice(0, 8).map((s) => {
          const name = `${s.firstName} ${s.lastName}`
          return (
            <RecordRow
              key={s.studentId}
              lead={<Avatar decorative name={name} size="md" />}
              title={<span data-clarity-mask="true">{name}</span>}
              sub={s.currentGradeLevel ? t('rooms.grade', { grade: s.currentGradeLevel }) : ''}
              onPress={() => onPick({ studentId: s.studentId, name })}
            />
          )
        })}
      </RecordGroup>
    </div>
  )
}

interface FormProps {
  schoolId: string
  title: string
  visit?: HealthVisitSummary
  detail?: HealthVisitDetail
  studentId: string
  name: string
  onClose: () => void
}

function Form({ schoolId, title, visit, detail, studentId, name, onClose }: FormProps) {
  const { t, i18n } = useTranslation('people')
  const timeZone = useSchoolSettings()?.timezone
  const record = useRecordVisit(schoolId)
  const update = useUpdateVisit(schoolId)
  const [why, setWhy] = useState<HealthReason | undefined>(detail?.why ?? undefined)
  const [note, setNote] = useState(detail?.whyNote ?? '')
  const [done, setDone] = useState<HealthAction[]>(detail?.done ?? [])
  const [then, setThen] = useState<HealthNext | undefined>(detail?.then ?? undefined)
  const [arrived] = useState(() => visit?.arrivedAt ?? new Date().toISOString())
  // One key per sheet, so trying again never opens a second visit.
  const [key] = useState(() => crypto.randomUUID())
  const [failed, setFailed] = useState<string>()

  const first = firstName(name)
  const told = !!detail?.family
  const message = !told && why && then ? familyMessage(t, i18n.language, first, clockLabel(arrived, i18n.language, timeZone), { why, note, done, then }) : undefined
  const needsWhy = !!then && !why
  const busy = record.isPending || update.isPending

  const save = async () => {
    if (busy || needsWhy) return
    setFailed(undefined)
    const written = {
      ...(why && { why }),
      ...(note.trim() && { whyNote: note.trim() }),
      ...(done.length && { done }),
      ...(then && { then }),
      ...(message && { familyMessage: message }),
    }
    try {
      let saved = visit ? await update.mutateAsync({ visitId: visit.visitId, ...written }) : await record.mutateAsync({ studentId, idempotencyKey: key, ...written })
      // A retry after a lost reply gets the first save back, so what was added since goes on top of it.
      if (!visit && failed) saved = await update.mutateAsync({ ...written, visitId: saved.visitId, familyMessage: saved.family ? undefined : message })
      toast.success(!message ? t('health.saved') : saved.family ? t('health.savedTold') : t('health.savedNotTold'))
      onClose()
    } catch (error) {
      setFailed(readApiError(error).message || t('health.saveFailed', { name: first }))
    }
  }

  const toggle = (action: HealthAction) => setDone((all) => (all.includes(action) ? all.filter((a) => a !== action) : [...all, action]))
  const label = (text: string) => <p className="m-0 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{text}</p>

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      height="full"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col gap-2">
          {needsWhy && <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('health.sayWhy')}</p>}
          {failed && <p role="alert" className="m-0 text-phone-footnote text-[rgb(var(--danger))]">{failed}</p>}
          <button type="button" className="ef-btn filled w-full" aria-disabled={busy || needsWhy || undefined} onClick={() => void save()}>
            {failed ? t('health.tryAgain') : message ? t('health.saveTell') : t('health.save')}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {label(t('health.whyLabel'))}
        <ChoiceChips aria-label={t('health.whyLabel')} options={HEALTH_REASONS.map((r) => ({ value: r, label: t(`health.why.${r}`) }))} value={why} onChange={(v) => setWhy(v as HealthReason)} />
        <PlainInput aria-label={t('health.note')} placeholder={t('health.note')} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        {label(t('health.doneLabel'))}
        <div role="group" aria-label={t('health.doneLabel')} className="ef-chips">
          {HEALTH_ACTIONS.map((a) => (
            <button key={a} type="button" role="checkbox" aria-checked={done.includes(a)} className="ef-chip" onClick={() => toggle(a)}>
              {t(`health.action.${a}`)}
            </button>
          ))}
        </div>
        {label(t('health.thenLabel'))}
        <Segmented aria-label={t('health.thenLabel')} value={then ?? null} onChange={setThen} options={HEALTH_NEXT.map((n) => ({ value: n, label: t(`health.next.${n}`) }))} />
        {label(t('health.told'))}
        <div data-clarity-mask="true" className="rounded-2xl bg-[rgb(var(--background-secondary))] p-3 text-phone-subhead text-[rgb(var(--text-primary))]">
          {told ? (
            <p className="m-0">{t('health.alreadyTold', { time: clockLabel(detail!.family!.toldAt, i18n.language, timeZone), message: detail!.family!.message })}</p>
          ) : (
            <p className="m-0">{message ? `“${message}”` : t('health.notYetTold')}</p>
          )}
          <p className="mb-0 mt-2 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('health.teacherSees')}</p>
        </div>
      </div>
    </Sheet>
  )
}
