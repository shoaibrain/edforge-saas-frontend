/**
 * Staff attendance (hajiri) for one school: a switch the school admin turns
 * on or off. It writes `features.staffAttendance` through the school
 * configuration (PATCH /schools/:id/configuration, TenantAdmin on the server;
 * the server merges `features`, so the other module switches are untouched).
 * While it is off, People hides Attendance and the server refuses marking.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Switch } from '@edforge/ui/forms'
import { useAuthStore } from '@/stores/auth.store'
import { tenantService } from '@/services/tenant.service'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'

export function StaffAttendanceSetting({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const isTenantAdmin = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin')
  const config = useQuery({
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
    enabled: !!schoolId,
  })
  const on = (config.data as { features?: { staffAttendance?: boolean } } | undefined)?.features?.staffAttendance === true
  const update = useMutation({
    mutationFn: (next: boolean) => tenantService.updateSchoolConfiguration(schoolId, { features: { staffAttendance: next } } as never),
    onSuccess: (_, next) => {
      void queryClient.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
      toast.success(next ? t('staffAttendance.turnedOn') : t('staffAttendance.turnedOff'))
    },
    onError: () => toast.error(t('staffAttendance.failed')),
  })

  return (
    <section className="rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))]" aria-labelledby="staff-attendance-title">
      <div className="flex items-start gap-4 px-4 py-4">
        <div className="min-w-0 flex-1">
          <h3 id="staff-attendance-title" className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('staffAttendance.title')}</h3>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('staffAttendance.body')}</p>
          {!isTenantAdmin && <p className="mt-2 text-xs italic text-[rgb(var(--text-tertiary))]">{t('staffAttendance.adminOnly')}</p>}
        </div>
        <Switch
          checked={on}
          disabled={!isTenantAdmin || config.isLoading || update.isPending}
          onChange={(next) => update.mutate(next)}
          aria-labelledby="staff-attendance-title"
        />
      </div>
    </section>
  )
}
