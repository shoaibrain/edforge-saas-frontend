/**
 * The Workspace form on every layout: the fixed choice lists, the patch of
 * what changed, and the read, edit and save of GET/PATCH
 * /tenants/:tenantId/settings (desktop `workspace.tsx`, phone
 * `phone/PhoneWorkspace.tsx`).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { showErrorToast } from '@/components/RequestIdRef'
import { useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { academicYearLabel } from '@edforge/date-utils'
import { currencyEnum } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import type { FieldLockViolation, WorkspaceLockHolder, WorkspaceSettings } from '@edforge/types'
import { useAuthStore } from '@/stores/auth.store'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { tenantService } from '@/services/tenant.service'

export type Regional = WorkspaceSettings['regional']

export const TIMEZONES = [
  { value: 'Asia/Kathmandu', offset: 'UTC+05:45' },
  { value: 'Asia/Kolkata', offset: 'UTC+05:30' },
  { value: 'UTC', offset: 'UTC+00:00' },
  { value: 'Europe/London', offset: 'UTC+00:00/+01:00' },
  { value: 'Europe/Paris', offset: 'UTC+01:00/+02:00' },
  { value: 'Asia/Tokyo', offset: 'UTC+09:00' },
  { value: 'Australia/Sydney', offset: 'UTC+10:00/+11:00' },
  { value: 'America/New_York', offset: 'UTC−05:00/−04:00' },
  { value: 'America/Chicago', offset: 'UTC−06:00/−05:00' },
  { value: 'America/Denver', offset: 'UTC−07:00/−06:00' },
  { value: 'America/Los_Angeles', offset: 'UTC−08:00/−07:00' },
  { value: 'America/Anchorage', offset: 'UTC−09:00/−08:00' },
  { value: 'Pacific/Honolulu', offset: 'UTC−10:00' },
  { value: 'America/Phoenix', offset: 'UTC−07:00' },
  { value: 'America/Mexico_City', offset: 'UTC−06:00' },
  { value: 'America/Bogota', offset: 'UTC−05:00' },
  { value: 'America/Lima', offset: 'UTC−05:00' },
  { value: 'America/Halifax', offset: 'UTC−04:00/−03:00' },
  { value: 'America/Sao_Paulo', offset: 'UTC−03:00' },
  { value: 'America/Argentina/Buenos_Aires', offset: 'UTC−03:00' },
  { value: 'Africa/Accra', offset: 'UTC+00:00' },
  { value: 'Africa/Lagos', offset: 'UTC+01:00' },
  { value: 'Africa/Cairo', offset: 'UTC+02:00/+03:00' },
  { value: 'Africa/Johannesburg', offset: 'UTC+02:00' },
  { value: 'Europe/Athens', offset: 'UTC+02:00/+03:00' },
  { value: 'Africa/Nairobi', offset: 'UTC+03:00' },
  { value: 'Europe/Istanbul', offset: 'UTC+03:00' },
  { value: 'Europe/Moscow', offset: 'UTC+03:00' },
  { value: 'Asia/Riyadh', offset: 'UTC+03:00' },
  { value: 'Asia/Tehran', offset: 'UTC+03:30' },
  { value: 'Asia/Dubai', offset: 'UTC+04:00' },
  { value: 'Asia/Kabul', offset: 'UTC+04:30' },
  { value: 'Asia/Karachi', offset: 'UTC+05:00' },
  { value: 'Asia/Dhaka', offset: 'UTC+06:00' },
  { value: 'Asia/Yangon', offset: 'UTC+06:30' },
  { value: 'Asia/Bangkok', offset: 'UTC+07:00' },
  { value: 'Asia/Jakarta', offset: 'UTC+07:00' },
  { value: 'Asia/Singapore', offset: 'UTC+08:00' },
  { value: 'Asia/Shanghai', offset: 'UTC+08:00' },
  { value: 'Asia/Manila', offset: 'UTC+08:00' },
  { value: 'Australia/Perth', offset: 'UTC+08:00' },
  { value: 'Asia/Seoul', offset: 'UTC+09:00' },
  { value: 'Australia/Adelaide', offset: 'UTC+09:30/+10:30' },
  { value: 'Pacific/Auckland', offset: 'UTC+12:00/+13:00' },
] as const
/** Only what Finance can bill in: a school set to any other currency could never write a money row. */
export const CURRENCIES = currencyEnum.options

/**
 * A school saved in a currency the list no longer offers (EUR before Finance's
 * list) still reads its own currency: one extra option that cannot be picked.
 */
export function savedCurrencyOption(
  saved: string | null | undefined,
  t: (key: string, options?: Record<string, unknown>) => string,
): { value: string; label: string; description: string; disabled: true } | null {
  if (!saved || (CURRENCIES as readonly string[]).includes(saved)) return null
  return { value: saved, label: t(`workspace.page.currencies.${saved}`, { defaultValue: saved }), description: t('workspace.page.currencyNotOffered'), disabled: true }
}
export const CALENDARS = ['bikram_sambat', 'gregorian'] as const
export const WEEK_STARTS = ['sunday', 'monday'] as const
export const DATE_ORDERS = ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY'] as const
/** Two languages ship; each is stored as the workspace locale. */
export const LOCALE_OF: Record<SupportedLanguage, string> = { en: 'en-US', ne: 'ne-NP' }

/** A holder named only by an ID is left out until the lock record names it (BA3). */
export const looksLikeId = (name: string) => /^[0-9a-f-]{16,}$/i.test(name.trim()) || name.trim() === ''
/** A year code ("S2-092344") or id instead of a name: the year is left out, the school stays (owner walk). */
const looksLikeYearCode = (name: string) => looksLikeId(name) || /^[a-z]{0,3}\d*[-_]\d{5,}$/i.test(name.trim())
export const holderText = (h: WorkspaceLockHolder) => {
  const year = looksLikeYearCode(h.yearName) ? '' : academicYearLabel({ name: h.yearName })
  return year ? `${h.schoolName} · ${year}` : h.schoolName
}

/** Only what changed: the server checks a locked key whenever it is present. */
function workspacePatch(before: WorkspaceSettings, after: WorkspaceSettings): Partial<WorkspaceSettings> {
  const regional: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(after.regional)) {
    if (value !== (before.regional as Record<string, unknown>)[key]) regional[key] = value
  }
  return Object.keys(regional).length ? { regional: regional as Regional } : {}
}

/** The saved settings, the form being edited, and its save. */
export function useWorkspaceForm() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const queryClient = useQueryClient()
  const [form, setForm] = useState<WorkspaceSettings | null>(null)
  // What the server holds. State, so a save clears the bar at once; the ref
  // lets the refetch effect see it without re-running.
  const [saved, setSavedState] = useState<WorkspaceSettings | null>(null)
  const savedRef = useRef<WorkspaceSettings | null>(null)
  const setSaved = (next: WorkspaceSettings | null) => {
    savedRef.current = next
    setSavedState(next)
  }
  const isAdmin = user?.globalRole === 'TenantAdmin'

  const query = useQuery<WorkspaceSettings>({
    queryKey: ['workspaceSettings', user?.tenantId],
    queryFn: () => tenantService.getWorkspaceSettings(user!.tenantId),
    enabled: !!user?.tenantId && isAdmin,
    staleTime: 5 * 60 * 1000,
  })

  useEffect(() => {
    if (!query.data) return
    const fresh = query.data
    // Take the server's values unless the person has edits in progress.
    setForm((prev) => {
      const before = savedRef.current
      const editing = !!prev && !!before && Object.keys(workspacePatch(before, prev).regional ?? {}).length > 0
      return editing ? prev : fresh
    })
    setSaved(fresh)
  }, [query.data])

  const save = useMutation({
    mutationFn: (patch: Partial<WorkspaceSettings>) => tenantService.updateWorkspaceSettings(user!.tenantId, patch),
    onSuccess: (_data, sent) => {
      const before = savedRef.current
      if (before) setSaved({ ...before, regional: { ...before.regional, ...(sent.regional ?? {}) } })
      void queryClient.invalidateQueries({ queryKey: ['workspaceSettings', user?.tenantId] })
      toast.success(t('workspace.page.saved'))
    },
    onError: (err: unknown) => {
      // A lock refusal names each field ({details: {violations}}); say which, in words, never the server's.
      const details = readApiError(err).payload.details as { violations?: FieldLockViolation[] } | undefined
      if (details?.violations?.length) {
        for (const v of details.violations) {
          const key = v.field.replace(/^regional\./, '')
          toast.error(t('workspace.page.lockToast', { field: t(`workspace.page.fields.${key}`, { defaultValue: key }), reason: t(`workspace.page.lockReason.${v.class}`) }))
        }
        return
      }
      showErrorToast(serverErrorMessage(err, t), err)
    },
  })

  const patch = useMemo(() => (form && saved ? workspacePatch(saved, form) : {}), [form, saved])
  const changes = Object.keys(patch.regional ?? {}).length
  return { query, form, setForm, saved, save, patch, changes }
}
