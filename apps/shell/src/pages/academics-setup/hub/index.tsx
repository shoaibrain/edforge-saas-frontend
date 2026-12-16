/**
 * School setup (`/academics/setup`, SET-B1): the four setup steps in order,
 * each with its state from the reads the school already has. On a phone it
 * is the PhoneHub board, with "Check School day" as the dock's action; wider,
 * the step bar every setup page shares sits above the same list.
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Clock } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { academicYearLabel, formatSchoolDate, localDigits } from '@edforge/date-utils'
import { Button, ErrorState, GroupedList, InlineAlert, ListRow, MobilePageFrame, PageHero, cn } from '@edforge/ui'
import { useActiveSchool, useSettings } from '@/lib/shell-context'
import { useShellLayout } from '@/hooks/useShellLayout'
import { useSchedulingAccess } from '@/lib/scheduling/access'
import { SettingsFrame, SettingsSkeleton } from '@/components/settings/SettingsShared'
import { useSetupBack } from '@/pages/settings/phone/shared'
import { SetupSteps } from '@/components/scheduling/SetupSteps'
import { SETUP_STEPS, type SetupStepId, type SetupStepState } from '@/components/scheduling/setup-steps'
import { useSetupHub, type SetupHubData } from './useSetupHub'
import { NeedsAttention } from './NeedsAttention'

const SCHOOL_DAY_HREF = '/academics/setup/day'
const TIMETABLE_HREF = '/academics/setup/timetable'
const TONE = { done: 'success', check: 'warning', todo: 'neutral' } as const
const BAR = { done: 'bg-[rgb(var(--state-success-mark))]', check: 'bg-[rgb(var(--state-warning-mark))]', todo: 'bg-[rgb(var(--track))]' } as const

function usePhone() {
  const layout = useShellLayout()
  return layout === 'phone-portrait' || layout === 'phone-landscape'
}

function useHubText() {
  const { t, i18n } = useTranslation('scheduling')
  const { calendarSystem, timezone } = useSettings()
  const n = (value: number) => localDigits(String(value), i18n.language)
  const date = (iso: string) => formatSchoolDate(iso, 'monthDay', { calendar: calendarSystem, timeZone: timezone, language: i18n.language })
  return { t, n, date, language: i18n.language }
}

function useHubBack() {
  const { t } = useTranslation('nav')
  return useSetupBack(t('module.academics'), '/academics')
}

export default function SetupHubPage() {
  const { t } = useHubText()
  const back = useHubBack()
  const phone = usePhone()
  const { activeSchoolId } = useActiveSchool()
  const access = useSchedulingAccess(activeSchoolId)
  const message = !activeSchoolId ? t('setup.noSchool') : !(access.canViewScheduling || access.canEditCalendar) ? t('setup.noAccess') : null
  if (message) {
    return (
      <SettingsFrame title={t('setup.title')} width="narrow" back={back}>
        <InlineAlert variant="info">{message}</InlineAlert>
      </SettingsFrame>
    )
  }
  return <SetupHub key={activeSchoolId} schoolId={activeSchoolId!} phone={phone} isLeader={access.isLeader} />
}

function subtitleOf(id: SetupStepId, data: SetupHubData, text: ReturnType<typeof useHubText>, yearName: string): string {
  const { t, n } = text
  const { counts } = data
  const counted = (key: string, value: number | null) => (value === null ? null : t(`setup.${key}`, { count: value, n: n(value) }))
  const parts: (string | null)[] =
    id === 'year'
      ? [yearName || null]
      : id === 'classes'
        ? counts.grades > 0 ? [counted('grades', counts.grades), counted('classes', counts.classrooms)] : []
        : id === 'day'
          ? [counts.bell ?? (counts.shifts > 0 ? counted('shifts', counts.shifts) : null)]
          : [counts.rooms ? counted('rooms', counts.rooms) : null]
  const shown = parts.filter(Boolean)
  return shown.length > 0 ? shown.join(' · ') : t(`setup.about.${id}`)
}

function Progress({ data }: { data: SetupHubData }) {
  const { t, n } = useHubText()
  const states = SETUP_STEPS.map((s) => data.status[s.id])
  const ready = states.filter((s) => s === 'done').length
  const check = states.filter((s) => s === 'check').length
  return (
    <section className="flex flex-col gap-2.5 rounded-xl bg-[rgb(var(--background-secondary))] p-4 phone-portrait:rounded-2xl">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-phone-headline font-semibold text-[rgb(var(--text-primary))]">{t('setup.progress', { ready: n(ready), total: n(states.length) })}</h2>
        {check > 0 && <span className="text-sm text-[rgb(var(--text-secondary))]">{t('setup.needsYou', { count: check, n: n(check) })}</span>}
      </div>
      <div aria-hidden="true" className="flex gap-1">
        {states.map((state: SetupStepState, i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full', BAR[state])} />
        ))}
      </div>
      <p className="m-0 text-sm leading-5 text-[rgb(var(--text-secondary))]">{t('setup.attendanceNote')}</p>
    </section>
  )
}

function StepList({ data, yearName }: { data: SetupHubData; yearName: string }) {
  const text = useHubText()
  const { t } = text
  const navigate = useNavigate()
  return (
    <GroupedList header={t('setup.inOrder')} footer={t('setup.footer')}>
      {SETUP_STEPS.map((step) => {
        const state = data.status[step.id]
        return (
          <ListRow
            key={step.id}
            icon={step.icon}
            title={t(`setup.steps.${step.id}`)}
            subtitle={subtitleOf(step.id, data, text, yearName)}
            status={{ tone: TONE[state], label: t(`setup.state.${state}`) }}
            href={step.href}
            onPress={() => void navigate({ to: step.href })}
          />
        )
      })}
    </GroupedList>
  )
}

function SetupHub({ schoolId, phone, isLeader }: { schoolId: string; phone: boolean; isLeader: boolean }) {
  const text = useHubText()
  const { t, language } = text
  const back = useHubBack()
  const navigate = useNavigate()
  const { activeSchool } = useActiveSchool()
  const { calendarSystem } = useSettings()
  const data = useSetupHub(schoolId, isLeader)
  const yearName = data.year ? localDigits(academicYearLabel(data.year, calendarSystem) || data.year.name, language) : ''
  const caption = [activeSchool?.name, yearName ? t('setup.yearCaption', { year: yearName }) : null].filter(Boolean).join(' · ')
  const state = data.isLoading ? 'loading' : data.isError ? 'error' : 'ready'
  const body: ReactNode = (
    <>
      {isLeader ? (
        <NeedsAttention schoolId={schoolId} attention={data.attention} text={text} />
      ) : (
        <InlineAlert variant="info">{t('setup.attention.askLeader')}</InlineAlert>
      )}
      <Progress data={data} />
      <StepList data={data} yearName={yearName} />
      {isLeader && (
        <GroupedList header={t('timetable.hubHeader')}>
          <ListRow
            icon={Clock}
            title={t('timetable.hubTitle')}
            subtitle={t('timetable.hubSubtitle')}
            href={TIMETABLE_HREF}
            onPress={() => void navigate({ to: TIMETABLE_HREF })}
          />
        </GroupedList>
      )}
    </>
  )

  if (phone) {
    return (
      <MobilePageFrame
        chrome="pushed"
        title={t('setup.title')}
        titleDisplay="hidden"
        subtitle={caption || undefined}
        back={back}
        state={state}
        onRetry={data.retry}
        errorTitle={t('setup.loadFailed')}
        primaryAction={{ label: t('setup.checkDay'), icon: Clock, onPress: () => void navigate({ to: SCHOOL_DAY_HREF }) }}
      >
        {body}
      </MobilePageFrame>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4.5 px-4 pb-9 pt-4 sm:px-7">
      {state === 'ready' && <SetupSteps status={data.status} />}
      <PageHero variant="page" title={t('setup.title')} description={caption || undefined} className="pb-0 md:pb-0" />
      {state === 'loading' ? (
        <SettingsSkeleton rows={5} />
      ) : state === 'error' ? (
        <ErrorState
          size="card"
          title={t('setup.loadFailed')}
          action={<Button variant="secondary" onClick={data.retry}>{t('common:tryAgain')}</Button>}
        />
      ) : (
        body
      )}
    </div>
  )
}
