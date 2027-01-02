/**
 * The school's own hours (SET-B5 follow-up): the business hours every
 * school-wide bell is checked against, and the period length the shift form
 * offers. A shift (a bell with grades and its own hours) is checked against
 * those hours instead, so a boarding school can run 06:00–11:00 and
 * 11:00–17:00 whatever the school-wide day is.
 *
 * One write: PATCH /schools/:id/configuration { startTime, endTime,
 * periodDuration }. The server refuses an end at or before the start, and a
 * school-wide bell whose periods fall outside them.
 */
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Clock } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import type { TFunction } from 'i18next'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { readApiError } from '@edforge/api-client'
import { Button, GroupedList, InlineAlert, ListRow, NativeSelect, Sheet, cn } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { SaveConflictSheet } from '@/components/settings/SaveConflictSheet'
import { saveOverLatest } from '@/lib/settings/save-over-latest'
import { tenantService } from '@/services/tenant.service'
import { useActiveSchool } from '@/lib/shell-context'
import { useAuthStore } from '@/stores/auth.store'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { schoolToday } from '@edforge/date-utils'
import { useSettings } from '@/lib/shell-context'
import { clock } from '../classes/parts'
import { usualPeriodMinutes } from './day'

const DURATIONS = [30, 35, 40, 45, 50, 55, 60] as const

export interface SchoolHoursValues {
  startTime: string
  endTime: string
  periodDuration: number
}

/** The one payload a save sends: only what changed. */
export function hoursChanges(before: SchoolHoursValues, after: SchoolHoursValues) {
  const body: Partial<SchoolHoursValues> = {}
  if (after.startTime !== before.startTime) body.startTime = after.startTime
  if (after.endTime !== before.endTime) body.endTime = after.endTime
  if (after.periodDuration !== before.periodDuration) body.periodDuration = after.periodDuration
  return body
}

/** Why a pair of hours cannot be saved, or null. Mirrors the server's own refusal. */
export function hoursProblem(values: SchoolHoursValues): 'order' | 'empty' | null {
  if (!values.startTime || !values.endTime) return 'empty'
  return values.startTime >= values.endTime ? 'order' : null
}

/** The lesson length the live bells run today, or null when none lists a lesson: what the hours line states first. */
function useUsualPeriodMinutes(schoolId: string): number | null {
  const bells = useBellSchedules(schoolId)
  const today = schoolToday(useSettings().timezone)
  return useMemo(() => usualPeriodMinutes(bells.data?.items ?? [], today), [bells.data, today])
}

function hoursLine(t: TFunction, at: (value: string) => string, values: SchoolHoursValues, usual: number | null): string {
  const range = { from: at(values.startTime), to: at(values.endTime) }
  return usual === null ? t('day.schoolHours.value', { ...range, minutes: values.periodDuration }) : t('day.schoolHours.valueBells', { ...range, minutes: usual })
}

function useSchoolHours(schoolId: string) {
  return useQuery({
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}

/**
 * Phone: one quiet row at the foot of the page, iOS Settings style. It opens
 * the hours sheet only for someone who may change them; anyone else reads it.
 */
export function SchoolHoursRow({ canEdit: mayEditDay }: { canEdit: boolean }) {
  const canEdit = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin') && mayEditDay
  const { t, i18n } = useTranslation('scheduling')
  const { activeSchoolId } = useActiveSchool()
  const schoolId = activeSchoolId ?? ''
  const config = useSchoolHours(schoolId)
  const usual = useUsualPeriodMinutes(schoolId)
  const [open, setOpen] = useState(false)
  const at = (value: string) => clock(value, i18n.language)
  const values: SchoolHoursValues = {
    startTime: config.data?.startTime ?? '10:00',
    endTime: config.data?.endTime ?? '16:00',
    periodDuration: config.data?.periodDuration ?? 45,
  }
  const value = config.isLoading ? t('day.schoolHours.loading') : !config.data ? t('day.schoolHours.unread') : hoursLine(t, at, values, usual)
  return (
    <>
      <GroupedList footer={t('day.schoolHours.body')}>
        <ListRow
          icon={Clock}
          title={t('day.schoolHours.title')}
          subtitle={value}
          accessory={canEdit && config.data ? 'chevron' : 'none'}
          onPress={canEdit && config.data ? () => setOpen(true) : undefined}
        />
      </GroupedList>
      {open && schoolId && <SchoolHoursSheet schoolId={schoolId} values={values} onClose={() => setOpen(false)} />}
    </>
  )
}

export function SchoolHoursCard({ canEdit: mayEditDay, className }: { canEdit: boolean; className?: string }) {
  const canEdit = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin') && mayEditDay
  const { t, i18n } = useTranslation('scheduling')
  const { activeSchoolId } = useActiveSchool()
  const schoolId = activeSchoolId ?? ''
  const config = useSchoolHours(schoolId)
  const usual = useUsualPeriodMinutes(schoolId)
  const [open, setOpen] = useState(false)
  const at = (value: string) => clock(value, i18n.language)
  const values: SchoolHoursValues = {
    startTime: config.data?.startTime ?? '10:00',
    endTime: config.data?.endTime ?? '16:00',
    periodDuration: config.data?.periodDuration ?? 45,
  }
  return (
    <>
      <section className={cn('flex flex-col gap-1.5 rounded-[14px] bg-[rgb(var(--background-secondary))] px-3.5 py-3 shadow-[0_0_0_1px_rgb(var(--border-primary)/0.35)]', className)}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 flex items-center gap-1.5 text-phone-subhead font-bold text-[rgb(var(--text-primary))]">
            <Clock className="h-4 w-4 text-[rgb(var(--text-secondary))]" aria-hidden="true" />
            {t('day.schoolHours.title')}
          </h2>
          {canEdit && config.data && (
            <Button variant="ghost" size="sm" className="min-h-11" onClick={() => setOpen(true)}>
              {t('day.schoolHours.edit')}
            </Button>
          )}
        </div>
        <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">
          {config.isLoading ? t('day.schoolHours.loading') : !config.data ? t('day.schoolHours.unread') : hoursLine(t, at, values, usual)}
        </p>
      </section>
      {open && schoolId && <SchoolHoursSheet schoolId={schoolId} values={values} onClose={() => setOpen(false)} />}
    </>
  )
}

const labels = { startTime: 'day.schoolHours.from', endTime: 'day.schoolHours.to', periodDuration: 'day.schoolHours.period' } as const

function SchoolHoursSheet({ schoolId, values, onClose }: { schoolId: string; values: SchoolHoursValues; onClose: () => void }) {
  const { t } = useTranslation('scheduling')
  const usual = useUsualPeriodMinutes(schoolId)
  const queryClient = useQueryClient()
  // The hours the sheet was opened on: `values` follows later reads.
  const [base, setBase] = useState<SchoolHoursValues>(values)
  const [draft, setDraft] = useState<SchoolHoursValues>(values)
  const [conflict, setConflict] = useState<{ saved: SchoolHoursValues; changed: (keyof SchoolHoursValues)[]; savedAt?: string } | null>(null)
  const problem = hoursProblem(draft)
  const changes = hoursChanges(base, draft)
  const save = useMutation({
    mutationFn: async ({ from, to }: { from: SchoolHoursValues; to: SchoolHoursValues }) => {
      const mine = hoursChanges(from, to)
      const outcome = await saveOverLatest({
        base: from,
        mine,
        read: () => tenantService.getSchoolConfiguration(schoolId),
        pick: (config) => ({ startTime: config.startTime ?? from.startTime, endTime: config.endTime ?? from.endTime, periodDuration: config.periodDuration ?? from.periodDuration }),
        write: (version) => tenantService.updateSchoolConfiguration(schoolId, { ...mine, expectedVersion: version } as never),
      })
      if (outcome.saved) return null
      const { latest, changed } = outcome
      return {
        saved: { startTime: latest.startTime ?? from.startTime, endTime: latest.endTime ?? from.endTime, periodDuration: latest.periodDuration ?? from.periodDuration },
        changed: changed as (keyof SchoolHoursValues)[],
        savedAt: latest.updatedAt,
      }
    },
    onSuccess: async (found) => {
      await queryClient.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
      if (found) {
        setConflict(found)
        return
      }
      toast.success(t('day.schoolHours.saved'))
      onClose()
    },
    onError: (err) => toast.error(t('day.schoolHours.failed'), { description: readApiError(err).message }),
  })
  return (
    <Sheet open onClose={onClose} title={t('day.schoolHours.title')} closeDisabled={save.isPending}>
      <div className="flex flex-col gap-4 pb-2">
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('day.schoolHours.body')}</p>
        <label className="flex items-center justify-between gap-3 text-base">
          <span>{t('day.schoolHours.from')}</span>
          <Input type="time" aria-label={t('day.schoolHours.from')} className="w-40" value={draft.startTime} onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} />
        </label>
        <label className="flex items-center justify-between gap-3 text-base">
          <span>{t('day.schoolHours.to')}</span>
          <Input type="time" aria-label={t('day.schoolHours.to')} className="w-40" value={draft.endTime} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} />
        </label>
        <label className="flex items-center justify-between gap-3 text-base">
          <span>{t('day.schoolHours.period')}</span>
          <NativeSelect className="w-40" aria-label={t('day.schoolHours.period')} value={String(draft.periodDuration)} onChange={(v) => v && setDraft({ ...draft, periodDuration: Number(v) })} options={DURATIONS.map((d) => ({ value: String(d), label: t('day.schoolHours.minutes', { minutes: d }) }))} />
        </label>
        {usual !== null && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('day.schoolHours.periodFromBells', { minutes: usual })}</p>}
        {conflict && (
          <SaveConflictSheet
            rows={conflict.changed.map((key) => ({ label: t(labels[key]), latest: String(conflict.saved[key]), mine: String(draft[key]) }))}
            savedAt={conflict.savedAt}
            busy={save.isPending}
            onClose={() => setConflict(null)}
            onSaveMine={() => {
              const to = { ...conflict.saved, ...changes }
              setBase(conflict.saved)
              setDraft(to)
              setConflict(null)
              save.mutate({ from: conflict.saved, to })
            }}
            onUseLatest={() => {
              setDraft((d) => {
                const kept = hoursChanges(base, d)
                for (const key of conflict.changed) delete kept[key]
                return { ...conflict.saved, ...kept }
              })
              setBase(conflict.saved)
              setConflict(null)
            }}
          />
        )}
        {problem && <InlineAlert variant="warning">{t(`day.schoolHours.problem.${problem}`)}</InlineAlert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" className="min-h-11" onClick={onClose}>{t('common:cancel')}</Button>
          <Button className="min-h-11" disabled={!!problem || !!conflict || Object.keys(changes).length === 0} isLoading={save.isPending} onClick={() => save.mutate({ from: base, to: draft })}>
            {t('day.schoolHours.save')}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
