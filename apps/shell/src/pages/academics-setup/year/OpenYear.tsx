/**
 * "Open 2084?" (S5-07, P-8 screen 9): what opening does, as the server's
 * activate rules have it (the year becomes the open one, the open year
 * closes, the dates lock), confirmed by typing OPEN 2084. When the server
 * refuses the transition, its message shows and the year can be opened
 * anyway with a reason. The opened year is then made current.
 */
import { useState, type ReactNode } from 'react'
import { CalendarRange, Flag, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import { Button, Field, InlineAlert, Input, Modal } from '@edforge/ui'
import { readApiError } from '@edforge/api-client'
import type { PlanCalendar, PlanYear } from './plan'
import { OVERRIDE_REASON_MIN, SetCurrentError, canOverride, confirmMatches, useYearStatus } from './status'
import { WriteError } from './fields'
import { yearName } from './view'

interface OpenYearProps {
  schoolId: string
  year: PlanYear
  /** The year open now, which closes. */
  openYear: PlanYear | null
  today: string
  calendar: PlanCalendar
  language: string
  onClose: () => void
}

function Consequence({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <span aria-hidden="true" className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-lg bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-base font-medium text-[rgb(var(--text-primary))]">{title}</span>
        <span className="block text-sm text-[rgb(var(--text-secondary))]">{detail}</span>
      </span>
    </li>
  )
}

export function OpenYearDialog({ schoolId, year, openYear, today, calendar, language, onClose }: OpenYearProps) {
  const { t } = useTranslation('calendar')
  const { open, makeCurrent } = useYearStatus(schoolId)
  const name = yearName(year, calendar, language)
  const phrase = t('year.open.phrase', { year: yearName(year, calendar, 'en') })
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState('')
  const [reasonTried, setReasonTried] = useState(false)
  const error = open.error
  const currentFailed = error instanceof SetCurrentError
  const refused = !!error && !currentFailed && canOverride(error)
  const busy = open.isPending || makeCurrent.isPending

  const done = () => {
    toast.success(t('year.open.opened', { year: name }))
    onClose()
  }
  const submit = () => {
    if (!refused) return open.mutate({ year }, { onSuccess: done })
    setReasonTried(true)
    if (reason.trim().length < OVERRIDE_REASON_MIN) return
    open.mutate({ year, reason }, { onSuccess: done })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('year.open.title', { year: name })}
      description={t('year.open.today', { date: formatSchoolDate(today, 'long', { calendar, language, secondary: calendar === 'bikram_sambat' }) })}
      presentation="auto"
      closeDisabled={busy}
      footer={
        currentFailed ? (
          <div className="flex gap-2">
            <Button className="min-h-11 flex-1" onClick={() => makeCurrent.mutate(year, { onSuccess: done })} isLoading={makeCurrent.isPending}>
              {t('year.open.makeCurrent')}
            </Button>
            <Button variant="outline" className="min-h-11" onClick={onClose} disabled={busy}>
              {t('year.open.notYet')}
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button className="min-h-11 flex-1" onClick={submit} isLoading={open.isPending} disabled={!confirmMatches(typed, phrase)}>
              {refused ? t('year.open.anyway') : t('year.open.confirm', { year: name })}
            </Button>
            <Button variant="outline" className="min-h-11" onClick={onClose} disabled={busy}>
              {t('year.open.notYet')}
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <ul className="m-0 list-none divide-y divide-[rgb(var(--border-primary)/0.15)] p-0">
          <Consequence icon={<Flag className="h-4 w-4" />} title={t('year.open.becomes', { year: name })} detail={t('year.open.becomesDetail')} />
          {openYear && openYear.id !== year.id && (
            <Consequence icon={<Lock className="h-4 w-4" />} title={t('year.open.closes', { year: yearName(openYear, calendar, language) })} detail={t('year.open.closesDetail')} />
          )}
          <Consequence
            icon={<CalendarRange className="h-4 w-4" />}
            title={t('year.open.locks')}
            detail={t('year.open.locksDetail', { range: formatSchoolDateRange(year.startDate, year.endDate, 'medium', { calendar, language }) })}
          />
        </ul>

        {currentFailed ? (
          <>
            <InlineAlert variant="warning">{t('year.open.openNotCurrent', { year: name })}</InlineAlert>
            <WriteError error={makeCurrent.error instanceof SetCurrentError ? makeCurrent.error.failure : (makeCurrent.error ?? (error as SetCurrentError).failure)} />
          </>
        ) : (
          <>
            <Field label={t('year.open.type', { phrase })} required helperText={t('year.open.undo')}>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="min-h-11 text-base" />
            </Field>
            {refused ? (
              <>
                <InlineAlert variant="warning" title={t('year.open.refused')}>
                  {readApiError(error).message}
                </InlineAlert>
                <Field
                  label={t('year.open.reason')}
                  required
                  error={reasonTried && reason.trim().length < OVERRIDE_REASON_MIN ? t('year.open.reasonShort', { n: localDigits(String(OVERRIDE_REASON_MIN), language) }) : undefined}
                >
                  <Input value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-11 text-base" />
                </Field>
              </>
            ) : (
              <WriteError error={error} />
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
