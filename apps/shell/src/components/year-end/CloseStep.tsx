/**
 * Close the year, step 2: pick the last day of school, then end every
 * enrollment still open in the year, showing what was closed, what was
 * already closed and what failed (a second run retries those). Afterwards
 * offer to make the next year the current one.
 */
import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { retrySingleHolder, singleHolderMessageKey } from '@edforge/api-client'
import { formatSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, Checkbox, DateInput, InlineAlert, PreviewApply, Select } from '@edforge/ui'
import { tenantService } from '@/services/tenant.service'
import { closeYearEnrollments, type CloseYearResult } from './year-end.service'
import { yearEndRefusal } from './year-end'
import type { YearOption } from './year-end'

export interface CloseStepProps {
  schoolId: string
  year: YearOption
  years: readonly YearOption[]
  calendarSystem: string
  canClose: boolean
  /** The year students were promoted into, offered as the next current year. */
  nextYearId: string | null
  /** The grades not promoted yet, by name; null while the school's grades are unknown. */
  unpromotedGrades: readonly string[] | null
}

export function CloseStep({ schoolId, year, years, calendarSystem, canClose, nextYearId, unpromotedGrades }: CloseStepProps) {
  const { t, i18n } = useTranslation('settings')
  const today = useSchoolToday()
  const [lastDay, setLastDay] = useState(year.endDate ?? today)
  const [result, setResult] = useState<CloseYearResult | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [closeUnpromoted, setCloseUnpromoted] = useState(false)
  const format = (date: string) => formatSchoolDate(date, 'medium', { calendar: calendarSystem, language: i18n.language })
  const dateText = format(lastDay)
  const early = !!year.endDate && !!lastDay && lastDay < year.endDate
  const pendingGrades = unpromotedGrades ?? []
  const blockedByGrades = pendingGrades.length > 0 && !closeUnpromoted

  const close = useMutation({
    mutationFn: () => closeYearEnrollments(schoolId, year.id, lastDay),
    onSuccess: (r) => {
      setRefusal(null)
      setResult(r)
    },
    onError: (err) => setRefusal(yearEndRefusal(err, t)),
  })

  if (!canClose) return <InlineAlert variant="info">{t('yearEnd.close.roleRead')}</InlineAlert>

  if (result) {
    return (
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-3 gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5">
          {(['closed', 'alreadyClosed', 'errors'] as const).map((k) => (
            <div key={k}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t(`yearEnd.close.result.${k}`)}</dt>
              <dd className="text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{result[k]}</dd>
            </div>
          ))}
        </dl>
        {result.errors > 0 ? (
          <InlineAlert variant="warning">
            <span className="flex flex-wrap items-center gap-3">
              {t('yearEnd.close.errors', { count: result.errors })}
              <Button variant="outline" size="sm" onClick={() => close.mutate()} isLoading={close.isPending}>{t('yearEnd.close.again')}</Button>
            </span>
          </InlineAlert>
        ) : (
          <InlineAlert variant="success">{t('yearEnd.close.done', { year: year.name, date: dateText })}</InlineAlert>
        )}
        {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
        <MakeCurrent schoolId={schoolId} year={year} years={years} nextYearId={nextYearId} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <DateInput label={t('yearEnd.close.lastDay')} value={lastDay} onChange={setLastDay} calendarSystem={calendarSystem} today={today} />
      {early && year.endDate && (
        <InlineAlert variant="warning">{t('yearEnd.close.early', { date: dateText, year: year.name, end: format(year.endDate) })}</InlineAlert>
      )}
      {pendingGrades.length > 0 && (
        <InlineAlert variant="warning" title={t('yearEnd.close.notPromotedTitle', { count: pendingGrades.length })}>
          <span className="flex flex-col gap-2">
            {t('yearEnd.close.notPromotedBody', { grades: pendingGrades.join(', ') })}
            <Checkbox label={t('yearEnd.close.notPromotedConfirm')} checked={closeUnpromoted} onChange={(e) => setCloseUnpromoted(e.target.checked)} />
          </span>
        </InlineAlert>
      )}
      <PreviewApply
        layout="section"
        title={t('yearEnd.close.previewTitle')}
        summary={t('yearEnd.close.previewSummary', { year: year.name, date: dateText })}
        state="ready"
        loadingLabel=""
        lines={[
          { id: 'end', tone: 'red', label: t('yearEnd.close.lineEnd', { year: year.name, date: dateText }) },
          { id: 'keep', tone: 'teal', label: t('yearEnd.close.lineKeep') },
          ...(unpromotedGrades?.length === 0 ? [{ id: 'promoted', tone: 'teal' as const, label: t('yearEnd.close.allPromoted') }] : []),
        ]}
        warnings={[t('yearEnd.close.cannotUndo')]}
        refusal={refusal ? <InlineAlert variant="danger">{refusal}</InlineAlert> : undefined}
        confirm={{ label: t('yearEnd.close.confirm') }}
        primary={{ label: t('yearEnd.close.apply', { year: year.name }), onClick: () => close.mutate(), danger: true, busy: close.isPending, disabled: !lastDay || blockedByGrades }}
      />
    </div>
  )
}

function MakeCurrent({ schoolId, year, years, nextYearId }: { schoolId: string; year: YearOption; years: readonly YearOption[]; nextYearId: string | null }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const options = years.filter((y) => y.id !== year.id && y.status !== 'completed')
  const [pick, setPick] = useState<string | null>(options.some((y) => y.id === nextYearId) ? nextYearId : options[0]?.id ?? null)
  const [done, setDone] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const chosen = options.find((y) => y.id === pick)

  const makeCurrent = useMutation({
    mutationFn: (yearId: string) => retrySingleHolder(() => tenantService.setCurrentAcademicYear(schoolId, yearId)),
    onSuccess: () => {
      setRefusal(null)
      setDone(chosen?.name ?? '')
      queryClient.invalidateQueries({ queryKey: ['academicYears', schoolId] })
      queryClient.invalidateQueries({ queryKey: currentAcademicYearKey(schoolId) })
    },
    onError: (err) => {
      const holderKey = singleHolderMessageKey(err)
      setRefusal(holderKey ? t(`common:${holderKey}`) : yearEndRefusal(err, t))
    },
  })

  if (options.length === 0) return null
  if (done !== null) return <InlineAlert variant="success">{t('yearEnd.current.done', { year: done })}</InlineAlert>

  return (
    <section aria-labelledby="year-end-current" className="flex flex-col gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-4 py-3.5">
      <h3 id="year-end-current" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('yearEnd.current.title')}</h3>
      <p className="text-sm text-[rgb(var(--text-secondary))]">{t('yearEnd.current.body')}</p>
      {options.length > 1 && (
        <Select label={t('yearEnd.current.label')} value={pick} onChange={setPick} options={options.map((y) => ({ value: y.id, label: y.name }))} />
      )}
      {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
      <div>
        <Button onClick={() => pick && makeCurrent.mutate(pick)} disabled={!pick} isLoading={makeCurrent.isPending}>
          {t('yearEnd.current.apply', { year: chosen?.name ?? '' })}
        </Button>
      </div>
    </section>
  )
}
