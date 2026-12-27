/**
 * Transport rules (design: people/transport/transport-rules), at
 * /settings?view=transport-rules. The school's own rules, each one sentence
 * with its value inside. The organization admin changes them, the principal
 * reads them. A rule the school has not set reads "not set": the server
 * applies none until it is. The server's switch (acadTransportRules) is off
 * until the driver's and helper's pages show what these rules refuse.
 */
import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate } from '@tanstack/react-router'
import { Bell, Bus, Calendar, CalendarOff, CircleCheck, Clock, FileText, Footprints, IdCard, UserCheck, Users } from 'lucide-react'
import {
  Button, Drawer, ErrorState, MobilePageFrame, NoAccess, OfflineBanner, ReadOnlyLine, SaveBar, SaveBarRoom,
  SettingValue, SettingsPage, SettingsRule, SettingsRules, SettingsSection, SettingsSkeleton,
  useHigToast, useIsPhone, useOnlineStatus,
} from '@edforge/ui'
import { Checkbox, NativeSelect, PlainInput, RadioGroup } from '@edforge/ui/forms'
import { useDockPlace } from '@edforge/config/dock-place'
import { useAcadFlag } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { apiGet, apiPatch } from '@edforge/api-client'
import { formatSchoolTime } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useSchoolGradeChips } from '@/components/scheduling/useSchoolGradeChips'
import { useSchoolChoices } from '@/hooks/useSchoolChoices'
import { rolesAt } from '@/lib/shell-people'
import { PAPERS, changedRules, paperKey, type Rules, type RulesView } from '@/lib/settings/transport-rules'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import { PageTitle } from './v2/PageTitle'

const PATH = '/academics/transport/rules'

export default function TransportRulesPage() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const on = useAcadFlag('acadTransportRules')
  const { status } = useFeatureSwitches()
  // Switched off, a typed address is no way in; wait for the school's switches before deciding.
  if (!on) return status === 'loading' ? <SettingsSkeleton /> : <Navigate to="/settings" replace />
  if (!schoolId) return null
  if (!isAdmin && !(user && rolesAt(user, schoolId).includes('Principal'))) {
    return <NoAccess page={t('transportRules.title')} title={t('transportRules.noAccessTitle')} who={t('transportRules.noAccessWho')} />
  }
  return <SchoolRules key={schoolId} schoolId={schoolId} canChange={isAdmin} />
}

const codeOf = (error: unknown): string | undefined =>
  (error as { code?: string; response?: { data?: { code?: string } } } | null)?.response?.data?.code ?? (error as { code?: string } | null)?.code

function SchoolRules({ schoolId, canChange }: { schoolId: string; canChange: boolean }) {
  const { t, i18n } = useTranslation('settings')
  const online = useOnlineStatus()
  const toast = useHigToast()
  const queryClient = useQueryClient()
  const { activeSchool } = useSchoolChoices()
  const { grades } = useSchoolGradeChips(schoolId)
  // The walk-home rule acts only on a handover the crew records (edforge#2668).
  const handoversOn = useAcadFlag('acadTransportHandovers')
  const [draft, setDraft] = useState<Partial<Rules>>({})
  const [editing, setEditing] = useState<keyof Rules | null>(null)

  const phone = useIsPhone()
  // The drawing goes back to Transport; a school without the bus pages came from Settings.
  const busPages = useAcadFlag('acadBusPages')
  useDockPlace({
    shape: 'record',
    kind: 'SchoolSettings',
    back: busPages ? { label: t('transportRules.backTransport'), href: '/people/transport' } : { label: t('transportRules.back'), href: '/settings' },
  })

  const key = ['transport-rules', schoolId]
  const read = useQuery({ queryKey: key, queryFn: () => apiGet<RulesView>(PATH, { schoolId }), retry: false })
  const changes = read.data ? changedRules(read.data.rules, draft) : {}
  const count = Object.keys(changes).length
  const save = useMutation({
    mutationFn: () => apiPatch<RulesView>(PATH, { schoolId, rules: changes }),
    onSuccess: (view) => {
      queryClient.setQueryData(key, view)
      setDraft({})
      toast({ message: t('transportRules.saved') })
    },
    // Someone else saved first: read theirs, and keep what was typed here to save again.
    onError: (error) => {
      if (codeOf(error) === 'TRANSPORT_RULES_CHANGED') void queryClient.invalidateQueries({ queryKey: key })
    },
  })

  if (codeOf(read.error) === 'TRANSPORT_RULES_DISABLED') return <Navigate to="/settings" replace />

  const rules: Rules | undefined = read.data ? { ...read.data.rules, ...draft } : undefined
  const readOnly = !canChange || !online
  const notSet = t('transportRules.notSet')

  const text = (rule: keyof Rules, value: Rules[keyof Rules]): string => {
    if (value === null || value === undefined) return rule === 'noCollectPlace' ? t('transportRules.noCollectUnset') : notSet
    if (rule === 'busAideRequired' || rule === 'emptyBusCheckRequired') return t(value ? 'transportRules.required' : 'transportRules.notRequired')
    if (rule === 'womanAideWhereGirlsRide') return t(value ? 'transportRules.yes' : 'transportRules.no')
    if (rule === 'nonStaffCrewTripLogin') return t(value ? 'transportRules.on' : 'transportRules.off')
    if (rule === 'stopWaitMinutes' || rule === 'missingToPrincipalMinutes') return t('transportRules.minutes', { count: value as number })
    if (rule === 'paperReminderDays') return t('transportRules.days', { count: value as number })
    // A clock time with no date: read and written in UTC so no zone shifts it.
    if (rule === 'afternoonChangeCutoff') return formatSchoolTime(`1970-01-01T${value as string}:00Z`, { timeZone: 'UTC', language: i18n.language })
    if (rule === 'noCollectPlace') return t('transportRules.staysOnBus', { place: value })
    if (rule === 'walkHomeFromGrade') return grades.find((g) => g.code === value)?.label ?? String(value)
    if (rule === 'requiredPapers') {
      const list = value as string[]
      return list.length ? list.map((p) => t(paperKey(p))).join(', ') : t('transportRules.noPapers')
    }
    return String(value)
  }

  /** The sentence with the rule's value where the translation puts it. */
  const sentence = (rule: keyof Rules): ReactNode => {
    const [before, after] = t(`transportRules.rule.${rule}`, { value: '\u0000' }).split('\u0000')
    return (
      <>
        {before}
        <SettingValue readOnly={readOnly} changed={rule in changes} onPress={() => setEditing(rule)}>
          {text(rule, rules![rule])}
        </SettingValue>
        {after}
      </>
    )
  }

  const groups = [
    ['onBus', [['busAideRequired', Users], ['womanAideWhereGirlsRide', UserCheck], ['emptyBusCheckRequired', CircleCheck]]],
    ['atStop', [['stopWaitMinutes', Clock], ...(handoversOn ? [['walkHomeFromGrade', Footprints] as const] : []), ['noCollectPlace', Bus]]],
    ['wrong', [['missingToPrincipalMinutes', Bell], ['afternoonChangeCutoff', CalendarOff]]],
    ['buses', [['requiredPapers', FileText], ['paperReminderDays', Calendar], ['nonStaffCrewTripLogin', IdCard]]],
  ] as const

  const page = (
    <SettingsPage
      wide
      head={<PageTitle title={t('transportRules.title')} line={activeSchool?.name} />}
      banner={online ? undefined : <OfflineBanner offline />}
      busy={read.isLoading}
    >
      {rules ? (
        <>
          <div className="grid items-start gap-x-6 md:grid-cols-2">
            {[groups.slice(0, 2), groups.slice(2)].map((column, i) => (
              <div key={i} className="min-w-0">
                {column.map(([group, rows]) => (
                  <SettingsSection key={group} title={t(`transportRules.group.${group}`)}>
                    <SettingsRules>
                      {rows.map(([rule, Icon]) => (
                        <SettingsRule key={rule} icon={Icon}>{sentence(rule)}</SettingsRule>
                      ))}
                    </SettingsRules>
                  </SettingsSection>
                ))}
              </div>
            ))}
          </div>
          {!canChange && <ReadOnlyLine>{t('transportRules.adminOnly')}</ReadOnlyLine>}
        </>
      ) : read.isError ? (
        <ErrorState title={t('transportRules.loadFailed')} onRetry={() => void read.refetch()} />
      ) : (
        <SettingsSkeleton />
      )}
      {count > 0 && <SaveBarRoom />}
    </SettingsPage>
  )

  return (
    <>
      {phone ? (
        // The bar draws the title with the school above it, as on the other place pages.
        <MobilePageFrame chrome="root" title={t('transportRules.title')} className="bg-transparent">
          <div className="-mx-4 -mt-5">{page}</div>
        </MobilePageFrame>
      ) : (
        page
      )}
      {count > 0 && canChange && online && (
        <SaveBar
          state={save.isPending ? 'saving' : save.isError ? 'error' : 'changed'}
          summary={t('transportRules.changes', { count })}
          action={t('transportRules.save', { count })}
          busyLabel={t('transportRules.saving')}
          error={{ what: t(codeOf(save.error) === 'TRANSPORT_RULES_CHANGED' ? 'transportRules.conflict' : 'transportRules.saveFailed') }}
          onAction={() => save.mutate()}
          quiet={{ label: t('transportRules.cancel'), onPress: () => { setDraft({}); save.reset() } }}
        />
      )}
      {editing && rules && (
        <RuleEditor
          rule={editing}
          value={rules[editing]}
          grades={grades}
          onClose={() => setEditing(null)}
          onDone={(value) => {
            setDraft((d) => ({ ...d, [editing]: value }))
            save.reset()
            setEditing(null)
          }}
        />
      )}
    </>
  )
}

const RANGES: Partial<Record<keyof Rules, [number, number]>> = {
  stopWaitMinutes: [1, 15],
  missingToPrincipalMinutes: [1, 60],
  paperReminderDays: [1, 90],
}
const FIELD = 'w-full rounded-[var(--radius-md)] border border-separator bg-background-primary px-3 py-2 text-base text-text-primary'

/** One rule's value, in a sheet. "Not set" clears it. */
function RuleEditor({ rule, value, grades, onClose, onDone }: {
  rule: keyof Rules
  value: Rules[keyof Rules]
  grades: { code: string; label: string }[]
  onClose: () => void
  onDone: (value: Rules[keyof Rules]) => void
}) {
  const { t } = useTranslation('settings')
  const [next, setNext] = useState(value)
  const range = RANGES[rule]
  const invalid = range && next !== null && (!Number.isInteger(next) || (next as number) < range[0] || (next as number) > range[1])
  const title = t(`transportRules.name.${rule}`)
  const bool = rule === 'busAideRequired' || rule === 'womanAideWhereGirlsRide' || rule === 'emptyBusCheckRequired' || rule === 'nonStaffCrewTripLogin'
  const words = rule === 'womanAideWhereGirlsRide' ? ['yes', 'no'] : rule === 'nonStaffCrewTripLogin' ? ['on', 'off'] : ['required', 'notRequired']
  const papers = (next as string[] | null) ?? []

  let field: ReactNode
  if (bool) {
    field = (
      <RadioGroup
        name={rule}
        aria-label={title}
        value={next === null ? '' : next ? 'true' : 'false'}
        onChange={(v) => setNext(v === 'true')}
        options={[{ value: 'true', label: t(`transportRules.${words[0]}`) }, { value: 'false', label: t(`transportRules.${words[1]}`) }]}
      />
    )
  } else if (rule === 'requiredPapers') {
    field = (
      <fieldset className="m-0 border-0 p-0">
        <legend className="sr-only">{title}</legend>
        {PAPERS.map((paper) => (
          <div key={paper} className="flex min-h-11 items-center">
            <Checkbox label={t(paperKey(paper))} checked={papers.includes(paper)} onChange={() => setNext(papers.includes(paper) ? papers.filter((p) => p !== paper) : [...papers, paper])} />
          </div>
        ))}
      </fieldset>
    )
  } else if (rule === 'walkHomeFromGrade') {
    field = (
      <NativeSelect
        aria-label={title}
        clearable
        placeholder={t('transportRules.notSet')}
        value={(next as string | null) ?? null}
        onChange={(v) => setNext(v)}
        options={grades.map((g) => ({ value: g.code, label: g.label }))}
      />
    )
  } else {
    field = (
      <PlainInput
        aria-label={title}
        aria-invalid={invalid || undefined}
        type={(range ? 'number' : rule === 'afternoonChangeCutoff' ? 'time' : 'text') as 'text'}
        min={range?.[0]}
        max={range?.[1]}
        maxLength={rule === 'noCollectPlace' ? 60 : undefined}
        className={FIELD}
        value={(next as string | number | null) ?? ''}
        onChange={(e) => setNext(e.target.value === '' ? null : range ? Number(e.target.value) : e.target.value)}
      />
    )
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={title}
      description={range ? t('transportRules.range', { min: range[0], max: range[1] }) : undefined}
      presentation="auto"
      sheetHeight="auto"
      size="sm"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="plain" onClick={() => onDone(null)}>{t('transportRules.clear')}</Button>
          <Button variant="filled" disabled={invalid} onClick={() => onDone(typeof next === 'string' ? next.trim() || null : next)}>{t('transportRules.done')}</Button>
        </div>
      }
    >
      {field}
    </Drawer>
  )
}
