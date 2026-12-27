/**
 * The school week on the planner (SY-05, S5-06, P-8 screen 6): the school
 * configuration's `schoolDays`, one write for the week
 * (PATCH /schools/:id/configuration), never per-day calendar-date writes.
 * Each day is a row with its check; a side panel on tablet and desktop, a
 * sheet on the phone. Organization admins change it while no year is open,
 * as the server rules; the configuration is read and refreshed under the one
 * key every module shares (`schoolConfigurationKey`).
 */
import { useState } from 'react'
import { Check } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { schoolWeek, weekdayName } from '@edforge/date-utils'
import { Button, Drawer } from '@edforge/ui'
import { tenantService } from '@/services/tenant.service'
import { cn } from '@/lib/utils'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { SaveConflictSheet } from '@/components/settings/SaveConflictSheet'
import { listChange } from '@/lib/settings/list-change'
import { saveOverLatest } from '@/lib/settings/save-over-latest'

/** The configuration write: the days the school is open, Sunday = 0, in order. */
export function schoolWeekBody(days: readonly number[]): { schoolDays: number[] } {
  return { schoolDays: [...new Set(days)].sort((a, b) => a - b) }
}

export function SchoolWeekSheet({
  schoolId,
  days,
  open,
  onClose,
  lockNote,
}: {
  schoolId: string
  days: readonly number[]
  open: boolean
  onClose: () => void
  /** "Locked once 2084 opens", for a year still being set up. */
  lockNote?: string | null
}) {
  const { t, i18n } = useTranslation('calendar')
  const queryClient = useQueryClient()
  const [picked, setPicked] = useState<number[]>([...days])
  const [wasOpen, setWasOpen] = useState(open)
  const [tried, setTried] = useState(false)
  // The week the sheet was opened on; a save is checked against it.
  const [base, setBase] = useState<number[]>([...days])
  const [theirs, setTheirs] = useState<number[] | null>(null)
  const [savedAt, setSavedAt] = useState<string>()
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPicked([...days])
      setBase([...days])
      setTheirs(null)
      setTried(false)
    }
  }
  const save = useMutation({
    mutationFn: (from: number[]) =>
      saveOverLatest({
        base: schoolWeekBody(from),
        mine: schoolWeekBody(picked),
        read: () => tenantService.getSchoolConfiguration(schoolId),
        pick: (config) => schoolWeekBody(config.schoolDays ?? from),
        write: (version) =>
          tenantService.updateSchoolConfiguration(schoolId, { ...schoolWeekBody(picked), expectedVersion: version } as never),
      }),
    onSuccess: (outcome, from) => {
      if (!outcome.saved) {
        setTheirs(schoolWeekBody(outcome.latest.schoolDays ?? from).schoolDays)
        setSavedAt(outcome.latest.updatedAt)
        return
      }
      toast.success(t('year.week.saved'))
      onClose()
    },
    onError: () => toast.error(t('year.week.failed')),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
      void queryClient.invalidateQueries({ queryKey: ['school-calendar-ledger'] })
    },
  })
  const trySave = () => {
    if (picked.length === 0) {
      setTried(true)
      return
    }
    save.mutate(base)
  }
  const names = (list: readonly number[]) => list.map((day) => weekdayName(day, i18n.language))
  const change = (list: readonly number[]) => listChange(names(base), names(list), (key, options) => t(key, options), i18n.language)
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t('year.week.sheetTitle')}
      description={t('year.week.foot')}
      presentation="auto"
      closeDisabled={save.isPending}
      footer={
        <div className="flex gap-2">
          <Button className="min-h-11 flex-1" onClick={trySave} isLoading={save.isPending} disabled={!!theirs}>
            {t('year.week.save')}
          </Button>
          <Button variant="outline" className="min-h-11" onClick={onClose} disabled={save.isPending}>
            {t('year.week.cancel')}
          </Button>
        </div>
      }
    >
      <ul role="group" aria-label={t('year.week.title')} className="m-0 flex list-none flex-col p-0">
        {schoolWeek([]).map(({ weekday }) => {
          const on = picked.includes(weekday)
          return (
            <li key={weekday} className="border-b-[0.5px] border-[rgb(var(--border-primary)/0.15)] last:border-b-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => setPicked((p) => (on ? p.filter((d) => d !== weekday) : [...p, weekday]))}
                className="flex min-h-11 w-full items-center gap-3 px-1 text-start text-base text-[rgb(var(--text-primary))]"
              >
                <span className="flex-1">{weekdayName(weekday, i18n.language)}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid h-6 w-6 place-items-center rounded-full border',
                    on ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]' : 'border-[rgb(var(--border-primary)/0.55)]',
                  )}
                >
                  {on && <Check className="h-4 w-4" strokeWidth={3} />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {tried && picked.length === 0 && (
        <p role="alert" className="m-0 mt-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {t('year.week.needOne')}
        </p>
      )}
      {lockNote && <p className="m-0 mt-3 text-sm text-[rgb(var(--text-secondary))]">{lockNote}</p>}
      {theirs && (
        <SaveConflictSheet
          rows={[{
            label: t('year.week.title'),
            latest: names(theirs).join(', '),
            mine: names(schoolWeekBody(picked).schoolDays).join(', '),
            latestNote: change(theirs),
            mineNote: change(schoolWeekBody(picked).schoolDays),
          }]}
          savedAt={savedAt}
          busy={save.isPending}
          onClose={() => setTheirs(null)}
          onSaveMine={() => {
            setBase(theirs)
            setTheirs(null)
            save.mutate(theirs)
          }}
          onUseLatest={() => {
            setPicked(theirs)
            setBase(theirs)
            setTheirs(null)
          }}
        />
      )}
    </Drawer>
  )
}
