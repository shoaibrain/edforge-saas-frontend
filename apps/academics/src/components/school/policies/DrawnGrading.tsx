/**
 * The drawn Grading settings page (shell-settings-grading), at /settings?view=grading: how a term grade
 * is worked out and what it takes to move up, in sentences. Every value opens
 * the editor that holds it until the settings editors are drawn. The drawn rules the server holds no value for and the scope lines
 * are left out.
 */
import { Fragment, useMemo, type ReactNode } from 'react'
import { ArrowUp, BadgeCheck, ChevronRight, ListChecks, Lock, Pencil } from 'lucide-react'
import { formatSchoolTime, useSchoolDate } from '@edforge/date-utils'
import { appLinkClick, navigateApp } from '@edforge/config/school-context-channel'
import { useTranslation } from '@edforge/i18n'
import { usePersonas, useResourcePermissions } from '@edforge/abac'
import { useSchoolEnabledGradeOptions } from '@edforge/api-client/school-reads'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTenantContext } from '@edforge/forms'
import {
  ErrorState,
  NoAccess,
  OfflineBanner,
  useOnlineStatus,
  PageHead,
  ReadOnlyLine,
  SettingValue,
  SettingsPage,
  SettingsRule,
  SettingsRules,
  SettingsSection,
  SettingsSkeleton,
  focusRingInset,
  useBreakpoint,
  useMediaQuery,
} from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useCurrentAcademicYear } from '../../../hooks'
import { useGradingPolicies } from '../../../hooks/useGrades'
import { usePromotionRules } from '../../../hooks/usePromotionRules'
import { gradeWord } from '../classes/classes-model'
import { letterScale, promotionGroups, promotionKey } from './gradingLines'
import { archetypeDefaults } from './promotionDefaults'
import { Title } from '../../exams/stage/ExamHead'
import { useScoresDue } from './useScoresDue'


/** A translated sentence with controls where its `[[…]]` marks are, in whatever order the language puts them. */
function sentence(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/\[\[(\w+)\]\]/).map((piece, i) => <Fragment key={i}>{i % 2 ? parts[piece] : piece}</Fragment>)
}

/** The policies editor, on the Classes tab: another app's page, so addressed from the root. */
const editor = (search: Record<string, string> = {}) => `/academics/classrooms?${new URLSearchParams({ tab: 'policies', ...search })}`

/** Someone who doesn't lead the school gets the page saying whose it is, with nothing read. */
export function DrawnGrading({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useAcademicsI18n()
  const { t: tErrors } = useTranslation('errors')
  const { format } = useSchoolDate()
  const online = useOnlineStatus()
  const k = (key: string, values?: Record<string, unknown>) => t(`school.policies.drawn.${key}`, values)
  const personas = usePersonas(undefined, schoolId)
  const refused = !personas.includes('admin') && !personas.includes('principal')
  const canManage = useResourcePermissions('settings').manage
  const archetype = useTenantContext().archetype ?? null
  const policies = useGradingPolicies(refused ? '' : schoolId)
  const rules = usePromotionRules(refused ? '' : schoolId)
  const grades = useSchoolEnabledGradeOptions(schoolId)
  const year = useCurrentAcademicYear(schoolId, !refused)
  const due = useScoresDue(schoolId, year.data?.yearId ?? '', !refused)
  // Phone and iPad: the dock carries Back and the page names itself and its school.
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const docked = useBreakpoint() !== 'desktop' || touch
  useDockPlace({ shape: 'record', kind: 'SchoolSettings', back: { label: k('back'), href: '/settings' } })

  const sorted = useMemo(() => [...(policies.data ?? [])].sort((a, b) => a.policyName.localeCompare(b.policyName)), [policies.data])
  const def = sorted.find((p) => p.isDefault) ?? null
  const others = sorted.filter((p) => p !== def)
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' })

  const openPolicy = (policy: string) => navigateApp(editor({ mode: 'edit', policy, from: 'settings' }))
  const value = (text: string, onPress: () => void) => (
    <SettingValue readOnly={!canManage} onPress={onPress}>
      {text}
    </SettingValue>
  )

  const scale = def && def.schemeType !== 'division' ? letterScale(def) : null
  const moving = promotionGroups(rules.data ?? [], grades.options.map((o) => o.value), archetypeDefaults(archetype))

  // The score day is part of the page: a year or term that wasn't read is not "no day set".
  const dueUnread = year.isError || due.isError
  const rulesUnread = rules.isError || grades.failed || (rules.data === undefined && rules.fetchStatus === 'paused')

  // One chip for each share, in the order and joining words of the language.
  const weights = (def?.categoryWeights ?? []).filter((c) => c.weight > 0)
  const shares = (policy: string) =>
    list.formatToParts(weights.map((_, i) => String(i))).map((part, i) => {
      if (part.type !== 'element') return <Fragment key={i}>{part.value}</Fragment>
      const w = weights[Number(part.value)]!
      return <Fragment key={i}>{sentence(k('share', { name: w.categoryName, weight: '[[share]]' }), { share: value(k('percent', { n: w.weight }), () => openPolicy(policy)) })}</Fragment>
    })

  const dueSentence = () => {
    const date = format(due.date!, 'monthDayLong')
    const openYear = () => navigateApp('/academics/setup/year')
    return due.lastDay
      ? sentence(k('scoresUntilLastDay', { lastDay: '[[lastDay]]', date }), { lastDay: value(k('lastDay'), openYear) })
      : sentence(k('scoresUntil', { day: '[[day]]' }), { day: value(date, openYear) })
  }

  const body = () => {
    if (refused) return <NoAccess title={tErrors('accessDenied.screens.schoolSettings.title')} who={tErrors('accessDenied.screens.schoolSettings.grading')} />
    if (policies.isLoading || rules.isLoading || grades.isLoading || due.isLoading) return <SettingsSkeleton sections={2} />
    // A first read waiting for a connection has no data and no error: that is not "no policy".
    if (policies.isError || dueUnread || (policies.data === undefined && policies.fetchStatus === 'paused')) {
      return (
        <ErrorState
          title={k('loadFailed')}
          description={k('loadFailedBody')}
          onRetry={() => {
            void policies.refetch()
            if (year.isError) void year.refetch()
            if (due.isError) void due.refetch()
          }}
          size="card"
        />
      )
    }
    return (
      <>
        <SettingsSection title={k('grades')}>
          {def ? (
            <SettingsRules>
              <SettingsRule icon={Pencil}>
                {sentence(k('outOf'), { total: canManage ? k('ownTotal') : <b className="font-bold">{k('ownTotal')}</b> })}
              </SettingsRule>
              <SettingsRule icon={BadgeCheck}>
                {scale
                  ? sentence(k('letters', { letters: '[[letters]]', a: scale.first.letter, aMin: scale.first.min, b: scale.second.letter, bMin: scale.second.min }), {
                      letters: value(k(scale.signed ? 'letterRangeSigned' : 'letterRange', { from: scale.first.letter, to: scale.bottom }), () => openPolicy(def.policyId)),
                    })
                  : sentence(k('policy', { policy: '[[policy]]' }), { policy: value(def.policyName, () => openPolicy(def.policyId)) })}
              </SettingsRule>
              {weights.length > 0 && (
                <SettingsRule icon={ListChecks}>{sentence(k('counts', { parts: '[[parts]]' }), { parts: shares(def.policyId) })}</SettingsRule>
              )}
              {due.date && <SettingsRule icon={Lock}>{dueSentence()}</SettingsRule>}
            </SettingsRules>
          ) : (
            <div className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4">
              <b>{k(sorted.length ? 'noDefault' : 'empty')}</b>
              {canManage && !sorted.length && (
                <a href={editor({ mode: 'new', from: 'settings' })} onClick={appLinkClick(editor({ mode: 'new', from: 'settings' }))} className="ef-btn filled touch">
                  {t('school.policies.newPolicy')}
                </a>
              )}
            </div>
          )}
        </SettingsSection>
        {others.length > 0 && (
          <SettingsSection title={k('others')}>
            <ul role="list" className="m-0 list-none overflow-hidden rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-0">
              {others.map((p) => (
                <li key={p.policyId} className="border-t border-[rgb(var(--separator))] first:border-t-0">
                  <a
                    href={editor(canManage ? { mode: 'edit', policy: p.policyId, from: 'settings' } : {})}
                    onClick={appLinkClick(editor(canManage ? { mode: 'edit', policy: p.policyId, from: 'settings' } : {}))}
                    className={`flex min-h-14 items-center gap-3 px-4 py-2 text-[rgb(var(--text-primary))] no-underline ${focusRingInset}`}
                  >
                    <b className="min-w-0 flex-1 text-base leading-5.5 font-medium">{p.policyName}</b>
                    <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" />
                  </a>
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
                      pass: value(k('percent', { n: g.pass }), () => navigateApp(editor())),
                      attendance: value(k('percent', { n: g.attendance }), () => navigateApp(editor())),
                    },
                  )}
                </SettingsRule>
              ))}
            </SettingsRules>
          )}
        </SettingsSection>
        {!canManage && <ReadOnlyLine>{k('readOnly')}</ReadOnlyLine>}
      </>
    )
  }

  return (
    <SettingsPage
      busy={policies.isLoading}
      wide={refused}
      head={docked ? <div className="mb-2"><Title title={k('title')} sub={k('sub')} held /></div> : <PageHead title={k('title')} sub={k('sub')} />}
      banner={
        !online && !refused && policies.data && rules.data ? (
          // The shell draws no offline line of its own over a page that has one.
          <div data-page-offline="">
            <OfflineBanner
              className="mb-4"
              message={k('offline', { time: formatSchoolTime(new Date(Math.min(policies.dataUpdatedAt, rules.dataUpdatedAt)), { language: i18n.language }) })}
            />
          </div>
        ) : null
      }
    >
      {body()}
    </SettingsPage>
  )
}
