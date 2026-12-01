/**
 * T2 Schools hub (#717 plan A2, spec §11.7): the organization admin's tab
 * root with two or more schools. Search, a sentence across the schools, one
 * row per school with today's attendance, the week's line and, with billing
 * access, fees collected of billed in words (D1), then the school's top
 * moment. Schools still setting up fold into one row. Tapping a school makes
 * it the active school and opens its Academics.
 *
 * Figures show for the first ten schools only, read as each row comes near
 * the screen (useSchoolPulses); above ten the hub needs an organization
 * summary endpoint (TD-06). Once every listed school has answered, the
 * schools that need you move to the top.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Clock, Plus } from 'lucide-react'
import type { School } from '@edforge/types'
import { GroupedList, ListRow, MobilePageFrame, Ring, SearchBar, Sparkline, useConstrainedNetwork, useInView } from '@edforge/ui'
import { useCanAccess } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, localDigits, schoolToday } from '@edforge/date-utils'
import { useSettings } from '../../../lib/shell-context'
import { useSchoolChoices } from '../../../hooks/useSchoolChoices'
import { formatRate, useShortMoney } from '../../../hooks/useHomeData'
import { HUB_FIGURES_MAX, useSchoolPulses, type SchoolPulse } from '../../../hooks/useSchoolPulses'
import { needsYou } from '../../../lib/today-moments'
import { Monogram } from '../../layout/SchoolSwitcher'

const byName = (a: School, b: School) => a.name.localeCompare(b.name)

function PulseLines({ pulse }: { pulse: SchoolPulse }) {
  const { t, i18n } = useTranslation('dashboard')
  const money = useShortMoney()
  const constrained = useConstrainedNetwork()
  const num = (n: number) => localDigits(n, i18n.language)
  const { today, moment } = pulse
  const counted = today.status === 'ready' && today.total > 0

  let momentText: string | null = null
  if (today.status === 'no_school') momentText = t('phone.schools.noSchool')
  else if (today.status === 'failed' || today.status === 'refused') momentText = t('phone.schools.unavailable')
  else if (moment?.kind === 'attendance_open') {
    const left = moment.total - moment.taken
    momentText = t('phone.schools.momentOpen', { count: left, n: num(left) })
  } else if (moment?.kind === 'attendance_done') momentText = t('phone.schools.momentDone')
  else if (moment?.kind === 'quiet') momentText = t('phone.schools.momentQuiet')

  return (
    <>
      {(counted || pulse.money) && (
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-normal text-[rgb(var(--text-secondary))]">
          {counted && (
            <span className="inline-flex items-center gap-1.5">
              <Ring percentage={(today.taken / today.total) * 100} size={16} strokeWidth={3} tone="academics" />
              {today.rate == null
                ? t('phone.schools.rowNoRate', { taken: num(today.taken), total: num(today.total) })
                : t('phone.schools.row', { taken: num(today.taken), total: num(today.total), rate: formatRate(today.rate, i18n.language) })}
            </span>
          )}
          {counted && !constrained && pulse.week.length > 1 && (
            <Sparkline values={pulse.week} tone="academics" width={48} height={16} label={t('phone.schools.week')} />
          )}
          {pulse.money && (
            <span>{t('phone.schools.fees', { collected: money(pulse.money.collected), billed: money(pulse.money.billed) })}</span>
          )}
        </span>
      )}
      {momentText && <span className="mt-0.5 block text-sm font-normal leading-snug text-[rgb(var(--text-secondary))]">{momentText}</span>}
    </>
  )
}

function SchoolRow({ school, pulse, disabled, onSeen, onOpen }: {
  school: School
  pulse?: SchoolPulse
  disabled: boolean
  onSeen?: (id: string) => void
  onOpen: (id: string) => void
}) {
  const [ref, inView] = useInView<HTMLSpanElement>()
  useEffect(() => {
    if (inView) onSeen?.(school.id)
  }, [inView, onSeen, school.id])

  return (
    <ListRow
      leading={
        <span ref={ref} className="block">
          <Monogram name={school.name} className="h-10 w-10 rounded-xl" />
        </span>
      }
      title={
        <>
          <span className="block font-semibold">{school.name}</span>
          {pulse && <PulseLines pulse={pulse} />}
        </>
      }
      href="/academics"
      onPress={() => onOpen(school.id)}
      disabled={disabled}
    />
  )
}

export function SchoolsHub() {
  const { t, i18n } = useTranslation('dashboard')
  const { t: tNav } = useTranslation('nav')
  const navigate = useNavigate()
  const settings = useSettings()
  const canSeeMoney = useCanAccess('billing')
  const { schools, activeSchoolId, isTransitioning, choose } = useSchoolChoices()
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set())
  const num = (n: number) => localDigits(n, i18n.language)

  const running = useMemo(() => schools.filter((s) => s.status !== 'setup').sort(byName), [schools])
  const settingUp = useMemo(() => schools.filter((s) => s.status === 'setup').sort(byName), [schools])
  const figureIds = useMemo(() => running.slice(0, HUB_FIGURES_MAX).map((s) => s.id), [running])
  const pulses = useSchoolPulses(figureIds, seen, canSeeMoney)
  const settled = figureIds.length > 0 && figureIds.every((id) => pulses[id]?.settled)

  const onSeen = useCallback((id: string) => {
    setSeen((prev) => (prev.has(id) ? prev : new Set(prev).add(id)))
  }, [])
  const open = (id: string) => {
    if (id !== activeSchoolId) choose(id)
    void navigate({ href: '/academics' })
  }

  const ordered = useMemo(() => {
    if (!settled) return running
    const urgent = (s: School) => (pulses[s.id]?.moment && needsYou(pulses[s.id].moment!) ? 0 : 1)
    return [...running].sort((a, b) => urgent(a) - urgent(b))
  }, [running, pulses, settled])

  const needle = query.trim().toLowerCase()
  const filtered = needle ? ordered.filter((s) => s.name.toLowerCase().includes(needle) || s.code?.toLowerCase().includes(needle)) : ordered
  const visible = needle || showAll ? filtered : filtered.slice(0, HUB_FIGURES_MAX)

  const summary = useMemo(() => {
    if (!settled) return null
    const counted = figureIds.map((id) => pulses[id]).filter((p) => p.today.status === 'ready' && p.today.total > 0)
    if (counted.length === 0) return null
    const marked = counted.filter((p) => p.today.taken >= p.today.total).length
    const weighted = counted.filter((p) => p.today.rate != null && (p.recorded ?? 0) > 0)
    const recorded = weighted.reduce((sum, p) => sum + (p.recorded ?? 0), 0)
    const rate = recorded > 0 ? weighted.reduce((sum, p) => sum + p.today.rate! * (p.recorded ?? 0), 0) / recorded : null
    const language = i18n.language
    const counts = { marked: localDigits(marked, language), total: localDigits(counted.length, language) }
    return rate == null ? t('phone.schools.summaryNoRate', counts) : t('phone.schools.summary', { ...counts, rate: formatRate(rate, language) })
  }, [settled, figureIds, pulses, t, i18n.language])

  const date = formatSchoolDate(schoolToday(settings.timezone), 'weekday', { calendar: settings.calendarSystem, language: i18n.language })
  const caption = `${t('phone.schools.count', { count: schools.length, n: num(schools.length) })} · ${date}`
  const figuresFor = new Set(figureIds)

  return (
    <MobilePageFrame
      chrome="root"
      title={tNav('phoneTabs.schools')}
      caption={caption}
      accessory={<SearchBar value={query} onChange={setQuery} minChars={1} placeholder={t('phone.schools.search')} />}
    >
      {summary && !needle && <p className="m-0 px-4 text-base font-medium text-[rgb(var(--text-secondary))]">{summary}</p>}

      {visible.length === 0 ? (
        needle && <p className="m-0 px-4 py-6 text-center text-base text-[rgb(var(--text-secondary))]">{t('phone.schools.noMatch', { query })}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <GroupedList aria-label={tNav('phoneTabs.schools')}>
            {visible.map((s) => (
              <SchoolRow
                key={s.id}
                school={s}
                pulse={figuresFor.has(s.id) ? pulses[s.id] : undefined}
                disabled={isTransitioning}
                onSeen={figuresFor.has(s.id) ? onSeen : undefined}
                onOpen={open}
              />
            ))}
            {!needle && !showAll && filtered.length > HUB_FIGURES_MAX && (
              <ListRow title={t('phone.schools.showAll', { n: num(filtered.length) })} onPress={() => setShowAll(true)} />
            )}
          </GroupedList>
          {running.length > HUB_FIGURES_MAX && (
            <p className="m-0 px-4 text-sm leading-snug text-[rgb(var(--text-tertiary))]">{t('phone.schools.figuresFirst', { n: num(HUB_FIGURES_MAX) })}</p>
          )}
        </div>
      )}

      {settingUp.length > 0 && !needle && (
        <GroupedList aria-label={t('phone.schools.settingUp', { count: settingUp.length, n: num(settingUp.length) })}>
          <ListRow
            icon={Clock}
            title={t('phone.schools.settingUp', { count: settingUp.length, n: num(settingUp.length) })}
            subtitle={settingUp.length === 1 ? settingUp[0].name : undefined}
            href="/settings/organization"
            onPress={() => void navigate({ to: '/settings/organization' })}
          />
        </GroupedList>
      )}

      <GroupedList header={t('phone.schools.runOrganization')}>
        <ListRow
          icon={Plus}
          title={t('phone.schools.addSchool')}
          href="/settings/organization/schools/new"
          onPress={() => void navigate({ to: '/settings/organization/schools/new', search: { leaId: undefined } as never })}
        />
        <ListRow title={t('phone.schools.planCurriculum')} status={{ tone: 'neutral', label: t('phone.schools.coming') }} />
        <ListRow title={t('phone.schools.shareFees')} status={{ tone: 'neutral', label: t('phone.schools.coming') }} />
      </GroupedList>
    </MobilePageFrame>
  )
}
