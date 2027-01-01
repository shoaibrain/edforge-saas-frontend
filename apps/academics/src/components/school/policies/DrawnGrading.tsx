/**
 * The drawn Grading settings page (shell-settings-grading): how a term grade
 * is worked out and what it takes to move up, in sentences. Every value opens
 * today's editor on the Classes policies tab until the settings editors are
 * drawn. The drawn rules the server holds no value for and the scope lines
 * are left out.
 */
import { Fragment, useMemo, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowUp, BadgeCheck, ChevronRight, ListChecks, Pencil } from 'lucide-react'
import { useResourcePermissions } from '@edforge/abac'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTenantContext } from '@edforge/forms'
import {
  ErrorState,
  PageHead,
  ReadOnlyLine,
  SettingValue,
  SettingsFoot,
  SettingsPage,
  SettingsRule,
  SettingsRules,
  SettingsSection,
  SettingsSkeleton,
  focusRingInset,
  useBreakpoint,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useGradingPolicies } from '../../../hooks/useGrades'
import { usePromotionRules } from '../../../hooks/usePromotionRules'
import { gradeWord } from '../classes/classes-model'
import { letterScale, promotionGroups, promotionKey } from './gradingLines'
import { archetypeDefaults } from './promotionDefaults'

/** A translated sentence with controls where its `[[…]]` marks are, in whatever order the language puts them. */
function sentence(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/\[\[(\w+)\]\]/).map((piece, i) => <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>)
}

const editor = (search: Record<string, unknown>) => ({ to: '/classrooms', search: { tab: 'policies', ...search } as never })

export function DrawnGrading() {
  const { t, i18n } = useAcademicsI18n()
  const k = (key: string, values?: Record<string, unknown>) => t(`school.policies.drawn.${key}`, values)
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const canManage = useResourcePermissions('settings').manage
  const archetype = useTenantContext().archetype ?? null
  const policies = useGradingPolicies(schoolId)
  const rules = usePromotionRules(schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId)
  const phone = useBreakpoint() === 'phone'
  useDockPlace({ shape: 'record', kind: 'SchoolSettings', back: { label: k('back'), href: '/settings' } })

  const sorted = useMemo(() => [...(policies.data ?? [])].sort((a, b) => a.policyName.localeCompare(b.policyName)), [policies.data])
  const def = sorted.find((p) => p.isDefault) ?? null
  const others = sorted.filter((p) => p !== def)
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' })

  const openPolicy = (policy: string) => void navigate(editor({ mode: 'edit', policy, from: 'settings' }))
  const value = (text: string, onPress: () => void) => (
    <SettingValue readOnly={!canManage} onPress={onPress}>
      {text}
    </SettingValue>
  )

  const scale = def && def.schemeType !== 'division' ? letterScale(def) : null
  const moving = promotionGroups(rules.data ?? [], grades.options.map((o) => o.value), archetypeDefaults(archetype))

  const rulesUnread = rules.isError || grades.failed || (rules.data === undefined && rules.fetchStatus === 'paused')

  const body = () => {
    if (policies.isLoading || rules.isLoading || grades.isLoading) return <SettingsSkeleton />
    // A first read waiting for a connection has no data and no error: that is not "no policy".
    if (policies.isError || (policies.data === undefined && policies.fetchStatus === 'paused')) return <ErrorState title={k('loadFailed')} onRetry={() => void policies.refetch()} />
    return (
      <>
        <SettingsSection title={k('grades')}>
          {def ? (
            <SettingsRules>
              <SettingsRule icon={Pencil}>{t('school.gradingRead.outOf')}</SettingsRule>
              <SettingsRule icon={BadgeCheck}>
                {scale
                  ? sentence(k('letters', { letters: '[[letters]]', a: scale.first.letter, aMin: scale.first.min, b: scale.second.letter, bMin: scale.second.min }), {
                      letters: value(k(scale.signed ? 'letterRangeSigned' : 'letterRange', { from: scale.first.letter, to: scale.bottom }), () => openPolicy(def.policyId)),
                    })
                  : sentence(k('policy', { policy: '[[policy]]' }), { policy: value(def.policyName, () => openPolicy(def.policyId)) })}
              </SettingsRule>
              {def.categoryWeights.length > 0 && (
                <SettingsRule icon={ListChecks}>
                  {sentence(k('counts', { parts: '[[parts]]' }), {
                    parts: value(list.format(def.categoryWeights.map((c) => k('weight', { name: c.categoryName, weight: c.weight }))), () => openPolicy(def.policyId)),
                  })}
                </SettingsRule>
              )}
            </SettingsRules>
          ) : (
            <div className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
              <b>{k(sorted.length ? 'noDefault' : 'empty')}</b>
              {canManage && !sorted.length && (
                <Link {...editor({ mode: 'new', from: 'settings' })} className="ef-btn filled touch">
                  {t('school.policies.newPolicy')}
                </Link>
              )}
            </div>
          )}
        </SettingsSection>
        {others.length > 0 && (
          <SettingsSection title={k('others')}>
            <ul role="list" className="m-0 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0">
              {others.map((p) => (
                <li key={p.policyId} className="border-t border-[rgb(var(--separator))] first:border-t-0">
                  <Link
                    {...editor(canManage ? { mode: 'edit', policy: p.policyId, from: 'settings' } : {})}
                    className={`flex min-h-14 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))] no-underline ${focusRingInset}`}
                  >
                    <b className="min-w-0 flex-1 text-base leading-5.5 font-medium">{p.policyName}</b>
                    <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" />
                  </Link>
                </li>
              ))}
            </ul>
          </SettingsSection>
        )}
        <SettingsSection title={k('movingUp')}>
          {rulesUnread ? (
            <ErrorState
              size="inline"
              title={k('loadFailed')}
              onRetry={() => {
                void rules.refetch()
                if (grades.failed) grades.retry()
              }}
            />
          ) : (
            <SettingsRules>
              {moving.map((g) => (
                <SettingsRule key={g.grades.join()} icon={ArrowUp}>
                  {sentence(
                    t(`school.gradingRead.${promotionKey(g, moving.length === 1)}`, { pass: '[[pass]]', attendance: '[[attendance]]', grades: list.format(g.grades.map((code) => gradeWord(code, t, String))) }),
                    {
                      pass: value(k('percent', { n: g.pass }), () => void navigate(editor({}))),
                      attendance: value(k('percent', { n: g.attendance }), () => void navigate(editor({}))),
                    },
                  )}
                </SettingsRule>
              ))}
            </SettingsRules>
          )}
          {canManage && (
            <SettingsFoot>
              <Link {...editor({})} className="ef-tlink mx-0! px-0!">
                {k('planner')}
              </Link>
            </SettingsFoot>
          )}
        </SettingsSection>
        {!canManage && <ReadOnlyLine>{k('readOnly')}</ReadOnlyLine>}
      </>
    )
  }

  return (
    <SettingsPage busy={policies.isLoading} head={<PageHead title={k('title')} sub={k('sub')} schoolLine className={phone ? '[&>div]:mt-0' : undefined} />}>
      {body()}
    </SettingsPage>
  )
}
