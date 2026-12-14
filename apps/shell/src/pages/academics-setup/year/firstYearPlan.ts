/**
 * Starting a school's first year (SET-B3, DeskFirstRun / PhoneFirstYear):
 * the draft, its checks and its writes. The writes are the planner's own,
 * in order: the year (POST …/academic-years), its terms one grading period
 * each, the holidays one calendar block each (`addHolidays`), then the school
 * week when an admin changed it. A term that fails stops the steps after it,
 * and the result says what was saved.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { bsToGregorian, gregorianToBs } from '@aibrains/shared-types'
import type { CreateAcademicYearDto, HolidaySeedResponse } from '@aibrains/shared-types'
import { splitYear, type TermSpan } from '@edforge/ui'
import { isRefusal } from '@edforge/api-client'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { tenantService, type CreateGradingPeriodDto } from '@/services/tenant.service'
import { calendarKeys } from '@/hooks/useCalendar'
import { REFUSAL_SHOWN } from '@/hooks/useWriteErrorToast'
import type { PlanCalendar, PlanYear } from './plan'
import { addHolidays, seedHolidays, spanDays, type HolidayBody } from './holidays'
import { bsYearDates, bsYearOn, holidaysWithin } from './nextYear'
import { schoolWeekBody } from './SchoolWeek'
import { yearsKey } from './status'

/** The server's longest calendar block (BLOCK_TOO_LONG). */
export const MAX_BLOCK_DAYS = 45

export type TermPreset = 'four' | 'three' | 'two' | 'later'

export interface FirstYearDraft {
  name: string
  start: string
  end: string
  preset: TermPreset
  terms: TermSpan[]
  /** Use the seed list at all ("Start empty" turns it off). */
  useSeed: boolean
  /** Seed holidays turned off, by `holidayKey`. */
  off: string[]
  week: number[]
}

export interface FirstYearTerm {
  name: string
  start: string
  end: string
}

export const holidayKey = (h: Pick<HolidayBody, 'date' | 'name'>) => `${h.date}|${h.name}`

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10)
}

/** The year a first-run form starts on: the calendar year today falls in, or the one after the latest year. */
export function defaultDates(years: readonly PlanYear[], today: string, calendar: PlanCalendar): { name: string; start: string; end: string } {
  const latest = years.reduce((max, y) => (y.endDate.slice(0, 10) > max ? y.endDate.slice(0, 10) : max), '')
  const from = latest && latest >= today ? addDays(latest, 1) : today
  if (calendar === 'bikram_sambat') {
    const bs = bsYearOn(from)
    if (bs) {
      const dates = bsYearDates(bs)
      return { name: String(bs), start: dates.start, end: dates.end }
    }
  }
  const year = from.slice(0, 4)
  return { name: year, start: `${year}-01-01`, end: `${year}-12-31` }
}

/** The terms a preset makes, as whole months of the year. */
export function presetTerms(preset: TermPreset, names: { four: string[]; three: string[]; two: string[] }): TermSpan[] {
  return preset === 'later' ? [] : splitYear(names[preset])
}

/** The first day of the month `offset` months after the one `start` is in, in the school's calendar. */
function monthStart(calendar: PlanCalendar, start: string, offset: number): string {
  if (calendar === 'bikram_sambat') {
    const s = gregorianToBs(start)
    const index = s.month - 1 + offset
    return bsToGregorian(s.year + Math.floor(index / 12), (index % 12) + 1, 1).slice(0, 10)
  }
  const [y, m] = start.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1 + offset, 1)).toISOString().slice(0, 10)
}

/**
 * Each term's days: whole months counted from the year's first month, the
 * first term from the year's first day and the last to its last day, so the
 * terms touch end to end and cover the year.
 */
export function termDates(terms: readonly TermSpan[], draft: Pick<FirstYearDraft, 'start' | 'end'>, calendar: PlanCalendar): FirstYearTerm[] {
  if (!draft.start || !draft.end || draft.end < draft.start) return []
  return terms.map((term, i) => {
    const start = i === 0 ? draft.start : monthStart(calendar, draft.start, term.startMonth - 1)
    const end = i === terms.length - 1 ? draft.end : addDays(monthStart(calendar, draft.start, term.endMonth), -1)
    return { name: term.name.trim(), start, end: end > draft.end ? draft.end : end }
  })
}

/** The BS year the month ribbon draws, when the year is exactly 1 Baisakh to the end of Chaitra. */
export function ribbonYear(draft: Pick<FirstYearDraft, 'start' | 'end'>, calendar: PlanCalendar): number | null {
  if (calendar !== 'bikram_sambat' || !draft.start) return null
  const bs = bsYearOn(draft.start)
  if (!bs) return null
  const dates = bsYearDates(bs)
  return dates.start === draft.start && dates.end === draft.end ? bs : null
}

export type FirstYearProblem = 'name' | 'datesRequired' | 'datesOrder' | 'overlap' | 'termsShort' | 'termName' | 'week'

export function firstYearProblems(draft: FirstYearDraft, years: readonly PlanYear[], terms: readonly FirstYearTerm[]): { problem: FirstYearProblem; year?: string }[] {
  const out: { problem: FirstYearProblem; year?: string }[] = []
  const name = draft.name.trim()
  if (name.length < 4 || name.length > 20) out.push({ problem: 'name' })
  if (!draft.start || !draft.end) out.push({ problem: 'datesRequired' })
  else if (draft.end <= draft.start) out.push({ problem: 'datesOrder' })
  else {
    const clash = years.find((y) => draft.start <= y.endDate.slice(0, 10) && y.startDate.slice(0, 10) <= draft.end)
    if (clash) out.push({ problem: 'overlap', year: clash.name ?? '' })
    if (terms.some((t) => t.end < t.start)) out.push({ problem: 'termsShort' })
  }
  if (terms.some((t) => !t.name)) out.push({ problem: 'termName' })
  if (draft.week.length === 0) out.push({ problem: 'week' })
  return out
}

export interface SeedChoice {
  key: string
  body: HolidayBody
  days: number
  /** Longer than the server's longest block: it can't be added. */
  tooLong: boolean
}

type Seed = NonNullable<HolidaySeedResponse['seed']>

/** The seed's holidays and breaks that fall inside the year, in date order. */
export function seedChoices(seed: Seed | null, start: string, end: string): SeedChoice[] {
  if (!seed || !start || !end) return []
  return holidaysWithin(seedHolidays(seed), start, end).map((body) => {
    const days = spanDays(body.date, body.endDate)
    return { key: holidayKey(body), body, days, tooLong: days > MAX_BLOCK_DAYS }
  })
}

/** The holidays the form writes: the seed's, less those turned off and those too long to add. */
export function chosenHolidays(choices: readonly SeedChoice[], draft: Pick<FirstYearDraft, 'useSeed' | 'off'>): SeedChoice[] {
  if (!draft.useSeed) return []
  const off = new Set(draft.off)
  return choices.filter((c) => !c.tooLong && !off.has(c.key))
}

/** School days between two days, both counted: the week's days less the chosen holidays. */
export function countSchoolDays(from: string, to: string, week: readonly number[], holidays: readonly HolidayBody[]): number {
  if (!from || !to || to < from) return 0
  const days = new Set(week)
  let count = 0
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (!days.has(new Date(`${d}T00:00:00Z`).getUTCDay())) continue
    if (holidays.some((h) => h.date <= d && d <= (h.endDate ?? h.date))) continue
    count++
  }
  return count
}

/** POST …/academic-years: the server makes it the current year when the school has none. */
export function yearBody(draft: Pick<FirstYearDraft, 'name' | 'start' | 'end'>, calendar: PlanCalendar): CreateAcademicYearDto {
  const bs = (iso: string) => {
    const d = gregorianToBs(iso)
    return `${d.year}/${String(d.month).padStart(2, '0')}/${String(d.day).padStart(2, '0')}`
  }
  return {
    name: draft.name.trim(),
    startDate: draft.start,
    endDate: draft.end,
    ...(calendar === 'bikram_sambat' ? { startDateBS: bs(draft.start), endDateBS: bs(draft.end) } : {}),
  }
}

const TERM_TYPE: Record<number, CreateGradingPeriodDto['termType']> = { 1: 'year', 2: 'semester', 3: 'trimester', 4: 'quarter' }

/** POST …/grading-periods for each term, in order. */
export function termBodies(terms: readonly FirstYearTerm[]): CreateGradingPeriodDto[] {
  const termType = TERM_TYPE[terms.length] ?? 'quarter'
  return terms.map((t, i) => ({ name: t.name, termType, sequence: i + 1, startDate: t.start, endDate: t.end }))
}

export interface FirstYearPlan {
  draft: FirstYearDraft
  terms: FirstYearTerm[]
  holidays: HolidayBody[]
  /** The week to write, when it changed and the person may change it. */
  week: number[] | null
}

export type StepOutcome = 'saved' | 'failed' | 'skipped'

export interface StartedFirstYear {
  yearId: string
  /** Rows an earlier try had already saved; the server returned them instead of writing again (#1723). */
  existed: number
  terms: { saved: number; total: number; error?: unknown }
  /** `skipped` when a term failed first. */
  holidays: { total: number; added: number; failed: { body: HolidayBody; error: unknown }[]; skipped: boolean }
  /** Null when the week wasn't changed. */
  week: { outcome: StepOutcome; error?: unknown } | null
}

/** Whether anything after the year didn't save. */
export function partlySaved(result: StartedFirstYear): boolean {
  return result.terms.saved < result.terms.total || result.holidays.added < result.holidays.total || (!!result.week && result.week.outcome !== 'saved')
}

/** The step a start is on, for the progress line: the year, term n of total, holiday n of total, the week. */
export type StartProgress = { step: 'year' | 'week' } | { step: 'terms' | 'holidays'; done: number; total: number }

export function useStartFirstYear(schoolId: string, calendar: PlanCalendar) {
  const queryClient = useQueryClient()
  const [progress, setProgress] = useState<StartProgress | null>(null)
  const mutation = useMutation({
    mutationFn: async (plan: FirstYearPlan): Promise<StartedFirstYear> => {
      setProgress({ step: 'year' })
      const year = await tenantService.createAcademicYear(schoolId, yearBody(plan.draft, calendar))
      const yearId = year.id
      let existed = year.alreadyExisted ? 1 : 0
      const bodies = termBodies(plan.terms)
      const terms: StartedFirstYear['terms'] = { saved: 0, total: bodies.length }
      for (const body of bodies) {
        setProgress({ step: 'terms', done: terms.saved, total: bodies.length })
        try {
          if ((await tenantService.createGradingPeriod(schoolId, yearId, body, REFUSAL_SHOWN)).alreadyExisted) existed++
          terms.saved++
        } catch (error) {
          terms.error = error
          break
        }
      }
      const skipped = !!terms.error
      const failed = skipped || plan.holidays.length === 0 ? [] : await addHolidays(schoolId, yearId, plan.holidays, (done) => setProgress({ step: 'holidays', done, total: plan.holidays.length }), () => existed++)
      // addHolidays stops at a refusal: the ones after it weren't tried.
      const last = failed[failed.length - 1]
      const stoppedAt = last && isRefusal(last.error) ? plan.holidays.indexOf(last.body) : -1
      const added = skipped ? 0 : stoppedAt >= 0 ? stoppedAt - (failed.length - 1) : plan.holidays.length - failed.length
      let week: StartedFirstYear['week'] = null
      if (plan.week) {
        if (skipped) week = { outcome: 'skipped' }
        else {
          setProgress({ step: 'week' })
          try {
            await tenantService.updateSchoolConfiguration(schoolId, schoolWeekBody(plan.week) as never)
            week = { outcome: 'saved' }
          } catch (error) {
            week = { outcome: 'failed', error }
          }
        }
      }
      return { yearId, existed, terms, holidays: { total: plan.holidays.length, added, failed, skipped: skipped && plan.holidays.length > 0 }, week }
    },
    onSettled: () => {
      setProgress(null)
      void queryClient.invalidateQueries({ queryKey: yearsKey(schoolId) })
      void queryClient.invalidateQueries({ queryKey: ['grading-periods', schoolId] })
      void queryClient.invalidateQueries({ queryKey: ['calendar-blocks', schoolId] })
      void queryClient.invalidateQueries({ queryKey: ['school-calendar-ledger'] })
      void queryClient.invalidateQueries({ queryKey: calendarKeys.all })
      void queryClient.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
    },
  })
  return { ...mutation, progress }
}
