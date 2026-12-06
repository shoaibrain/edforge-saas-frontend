/**
 * The school week on the planner (SY-05, moved from About). Read for everyone
 * who opens the planner; organization admins change it while no year is open,
 * through the same write About used (PATCH /schools/:id/configuration). While a
 * year is open the week is locked, as the server rules: the override with a
 * reason waits for the configuration schema to accept it (see the report).
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { schoolWeek, weekdayName } from '@edforge/date-utils'
import { Button, Sheet } from '@edforge/ui'
import { tenantService } from '@/services/tenant.service'
import { cn } from '@/lib/utils'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'

export function SchoolWeekSheet({ schoolId, days, open, onClose }: { schoolId: string; days: readonly number[]; open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation('calendar')
  const queryClient = useQueryClient()
  const [picked, setPicked] = useState<number[]>([...days])
  const [wasOpen, setWasOpen] = useState(open)
  const [tried, setTried] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPicked([...days])
      setTried(false)
    }
  }
  const save = useMutation({
    mutationFn: () => tenantService.updateSchoolConfiguration(schoolId, { schoolDays: [...picked].sort() } as never),
    onSuccess: () => {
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
    save.mutate()
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('year.week.sheetTitle')}
      description={t('year.week.foot')}
      closeDisabled={save.isPending}
      closeOnBack
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>
            {t('year.week.cancel')}
          </Button>
          <Button onClick={trySave} isLoading={save.isPending}>
            {t('year.week.save')}
          </Button>
        </div>
      }
    >
      <div role="group" aria-label={t('year.week.title')} className="flex flex-wrap gap-2">
        {schoolWeek([]).map(({ weekday }) => {
          const on = picked.includes(weekday)
          return (
            <button
              key={weekday}
              type="button"
              aria-pressed={on}
              onClick={() => setPicked((p) => (on ? p.filter((d) => d !== weekday) : [...p, weekday]))}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm',
                on
                  ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'
                  : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))]',
              )}
            >
              {weekdayName(weekday, i18n.language)}
            </button>
          )
        })}
      </div>
      {tried && picked.length === 0 && (
        <p role="alert" className="m-0 mt-3 text-sm text-[rgb(var(--state-danger-fg))]">
          {t('year.week.needOne')}
        </p>
      )}
    </Sheet>
  )
}
