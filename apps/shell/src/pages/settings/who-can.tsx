/**
 * Who can do what (/settings/school/who-can): the few jobs schools differ on,
 * each a sentence with one choice and the people it means today. Admins always
 * can. An admin changes it; the principal reads it.
 */

import { useState } from 'react'
import { Navigate } from '@tanstack/react-router'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { Check, ClipboardCheck, Lock, Megaphone, UserCheck, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { ErrorState } from '@edforge/ui'
import { showErrorToast } from '@/components/RequestIdRef'
import { SettingsCard, SettingsFrame, SettingsFrameSkeleton, UnsavedChangesBar } from '@/components/settings/SettingsShared'
import { schoolsWithRole } from '@/lib/school-roles'
import { useShell } from '@/lib/shell-context'
import { getAccessChoices, saveAccessChoices, type AccessChoices, type AccessQuestion } from '@/services/access-choices.service'
import { listUsers } from '@/services/users.service'
import { useAuthStore } from '@/stores/auth.store'
import { CHOICE_ROLES, QUESTION_GROUPS, changedAnswers, chosen, firstLoss, type HolderRole, type Picks } from './who-can-model'
import { useSetupBack } from './phone/shared'

const ROLES: readonly HolderRole[] = ['Principal', 'VicePrincipal', 'Staff']
const choicesKey = (schoolId: string) => ['access-choices', schoolId] as const

const ICONS: Record<AccessQuestion, LucideIcon> = { staffSignIns: UserCheck, results: ClipboardCheck, notices: Megaphone }
const fullName = (u: { displayName?: string; firstName: string; lastName: string }) => u.displayName || `${u.firstName} ${u.lastName}`

/** The names of the admins and of each job at the school. Left out for someone who may not list people. */
function useHolders(schoolId: string) {
  const results = useQueries({
    queries: [undefined, ...ROLES].map((role) => ({
      queryKey: ['access-choices', schoolId, 'holders', role ?? 'admins'],
      queryFn: () => listUsers(role ? { schoolId, role, accountStatus: 'active' } : { globalRole: 'TenantAdmin', accountStatus: 'active' }),
      retry: false,
    })),
  })
  const [admins, ...jobs] = results.map((r) => r.data?.items.map(fullName))
  return { admins, jobs: Object.fromEntries(ROLES.map((role, i) => [role, jobs[i]])) as Record<HolderRole, string[] | undefined> }
}

function ChoiceMenu({ question, choices, value, fallback, onPick }: { question: AccessQuestion; choices: string[]; value: string; fallback: string; onPick: (choice: string) => void }) {
  const { t } = useTranslation('settings')
  const label = (choice: string) => t(`whoCan.choice.${choice}`)
  return (
    <Menu>
      <MenuButton className="inline-flex min-h-11 items-center rounded-lg bg-[rgb(var(--accent-primary)/0.12)] px-2 text-left font-semibold text-[rgb(var(--accent-primary))]">{label(value)}</MenuButton>
      <MenuItems anchor="bottom start" aria-label={t(`whoCan.job.${question}`)} className="z-50 max-w-[min(22rem,90vw)] rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-1 shadow-overlay">
        {choices.map((choice) => (
          <MenuItem key={choice}>
            <button type="button" aria-current={choice === value} onClick={() => onPick(choice)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm data-[focus]:bg-[rgb(var(--background-secondary))]">
              <Check aria-hidden="true" className={choice === value ? 'h-4 w-4 shrink-0' : 'invisible h-4 w-4 shrink-0'} />
              <span className="flex-1">{label(choice)}</span>
              {choice === fallback && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('whoCan.default')}</span>}
            </button>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  )
}

export function WhoCanContent({ schoolId, canChange }: { schoolId: string; canChange: boolean }) {
  const { t } = useTranslation('settings')
  const { activeSchool } = useShell()
  const back = useSetupBack(t('whoCan.back'), '/settings')
  const queryClient = useQueryClient()
  const [picks, setPicks] = useState<Picks>({})
  const query = useQuery({ queryKey: choicesKey(schoolId), queryFn: () => getAccessChoices(schoolId) })
  const holders = useHolders(schoolId)

  const save = useMutation({
    mutationFn: (data: AccessChoices) => saveAccessChoices(schoolId, data.version, changedAnswers(data, picks)),
    onSuccess: (data) => {
      queryClient.setQueryData(choicesKey(schoolId), data)
      setPicks({})
      toast.success(t('whoCan.saved'))
    },
    onError: (error) => {
      if (readApiError(error).code !== 'ACCESS_CHOICES_CHANGED') return showErrorToast(t('whoCan.saveFailed'), error)
      setPicks({})
      void query.refetch()
      toast.error(t('whoCan.changedElsewhere'))
    },
  })

  const title = t('whoCan.title')
  if (query.isPending) return <SettingsFrameSkeleton title={title} back={back} />
  if (query.isError) {
    return (
      <SettingsFrame title={title} back={back} width="narrow">
        <ErrorState onRetry={() => void query.refetch()} />
      </SettingsFrame>
    )
  }

  const data = query.data
  const dirty = Object.keys(changedAnswers(data, picks)).length > 0
  const loss = firstLoss(data, picks)

  const people = (choice: string) => {
    const roles = CHOICE_ROLES[choice] ?? []
    const vacant = roles.filter((role) => holders.jobs[role]?.length === 0).map((role) => t(`whoCan.role.${role}`))
    const names = [...new Set([...(holders.admins ?? []), ...roles.flatMap((role) => holders.jobs[role] ?? [])])]
    return [vacant.length > 0 ? t('whoCan.nobody', { jobs: vacant.join(', ') }) : '', names.join(', ')].filter(Boolean).join(' ')
  }
  // A vacant job loses nothing; a job whose people we can't list is named by the job.
  const losers = loss?.roles.flatMap((role) => holders.jobs[role] ?? [t(`whoCan.subject.${role}`)]) ?? []
  const lossLine = loss && losers.length > 0 && t('whoCan.loses', { who: losers.join(', '), job: t(`whoCan.job.${loss.question}`) })

  return (
    <SettingsFrame title={title} back={back} width="narrow" lead={activeSchool?.name}>
      {QUESTION_GROUPS.map((group) => (
        <SettingsCard key={group.id} title={t(`whoCan.group.${group.id}`)}>
          <ul className="m-0 list-none divide-y divide-[rgb(var(--border-primary))] p-0">
            {data.questions.filter((q) => group.questions.includes(q.question)).map((question) => {
              const value = chosen(question, picks)
              const names = people(value)
              const Icon = ICONS[question.question]
              return (
                <li key={question.question} className="flex gap-3 py-3">
                  <Icon aria-hidden="true" className="mt-3 h-5 w-5 shrink-0 text-[rgb(var(--text-secondary))]" />
                  <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[rgb(var(--text-primary))]">
                    <span>{t(`whoCan.lead.${question.question}`)}</span>
                    {canChange ? (
                      <ChoiceMenu question={question.question} choices={question.choices} value={value} fallback={question.default} onPick={(choice) => setPicks((p) => ({ ...p, [question.question]: choice }))} />
                    ) : (
                      <b>{t(`whoCan.choice.${value}`)}</b>
                    )}
                  </div>
                  {names && <small className="text-sm text-[rgb(var(--text-secondary))]">{names}</small>}
                  </div>
                </li>
              )
            })}
          </ul>
        </SettingsCard>
      ))}
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('whoCan.footer')} {t('whoCan.accountant')}</p>
      {!canChange && (
        <p className="m-0 flex items-center gap-1.5 text-sm text-[rgb(var(--text-secondary))]">
          <Lock aria-hidden="true" className="h-4 w-4" />
          {t('whoCan.readOnly')}
        </p>
      )}
      <UnsavedChangesBar
        isDirty={dirty}
        onReset={() => setPicks({})}
        onSave={() => save.mutate(data)}
        isSaving={save.isPending}
        message={lossLine ? `${lossLine} ${t('whoCan.effect')}` : t('whoCan.effect')}
      />
    </SettingsFrame>
  )
}

export default function WhoCanPage() {
  const user = useAuthStore((s) => s.user)
  const { activeSchoolId } = useShell()
  const { isOn, status } = useFeatureSwitches()
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const allowed = isAdmin || (!!activeSchoolId && schoolsWithRole(user, 'Principal').includes(activeSchoolId))

  if (status === 'loading') return null
  if (!isOn('acadSchoolAccessChoices') || !activeSchoolId || !allowed) return <Navigate to="/settings" replace />
  return <WhoCanContent key={activeSchoolId} schoolId={activeSchoolId} canChange={isAdmin} />
}
