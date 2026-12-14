import type { AttentionItem, AttentionSection } from '@/services/setup-attention.service'
import type { SetupStepId } from '@/components/scheduling/setup-steps'

export const SCHOOL_DAY_HREF = '/academics/setup/day'
export const SCHOOL_YEAR_HREF = '/academics/setup/year'

/** Where a classroom's teacher, staff and weekly periods are changed. */
export const classroomEditHref = (sectionId: string) => `/academics/classrooms/${sectionId}/edit`
/** Where students are added to a classroom. */
export const classroomAddStudentsHref = (sectionId: string) => `/academics/classrooms/${sectionId}?tab=people&mode=add`

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface AttentionChild {
  key: string
  title: string
  subtitle?: string
  href: string
}

export interface AttentionRow {
  key: string
  kind: AttentionItem['kind']
  severity: AttentionItem['severity']
  title: string
  detail: string
  /** One screen fixes the whole item. */
  href?: string
  /** Each classroom is fixed on its own screen. */
  children: AttentionChild[]
}

const STATUSES = new Set(['resigned', 'terminated', 'retired', 'suspended', 'on_leave'])

/** Every row the admin sees, blockers first, each saying what is wrong, why it matters and where it is fixed. */
export function attentionRows(items: readonly AttentionItem[], t: Translate, n: (value: number) => string): AttentionRow[] {
  const count = (sections: readonly AttentionSection[]) => ({ count: sections.length, n: n(sections.length) })
  const edit = (s: AttentionSection, subtitle?: string): AttentionChild => ({ key: s.sectionId, title: s.name, href: classroomEditHref(s.sectionId), ...(subtitle && { subtitle }) })
  const rows = items.map((item, i): AttentionRow => {
    const key = `${item.kind}-${i}`
    const base = { key, kind: item.kind, severity: item.severity }
    switch (item.kind) {
      case 'inactive_teacher': {
        const status = t(`setup.attention.status.${STATUSES.has(item.employmentStatus) ? item.employmentStatus : 'inactive'}`)
        return {
          ...base,
          title: t('setup.attention.inactive.title', { name: item.staffName ?? t('setup.attention.aTeacher'), status, ...count(item.sections) }),
          detail: t('setup.attention.inactive.detail'),
          children: item.sections.map((s) => edit(s)),
        }
      }
      case 'untimed_period':
        return {
          ...base,
          title: t('setup.attention.untimed.title', { period: item.periodName ?? t('setup.attention.aPeriod'), bell: item.bellName ?? t('setup.attention.theBell') }),
          detail: t('setup.attention.untimed.detail', count(item.sections)),
          href: SCHOOL_DAY_HREF,
          children: item.sections.map((s) => edit(s)),
        }
      case 'teacher_clash':
        return {
          ...base,
          title: t('setup.attention.clash.title', { name: item.staffName ?? t('setup.attention.aTeacher'), period: item.periodName ?? t('setup.attention.aPeriod') }),
          detail: t('setup.attention.clash.detail', { first: item.sections[0]?.name ?? '', second: item.sections[1]?.name ?? '' }),
          children: item.sections.map((s) => edit(s)),
        }
      case 'no_meetings':
        return {
          ...base,
          title: t('setup.attention.noMeetings.title', count(item.sections)),
          detail: t('setup.attention.noMeetings.detail'),
          children: item.sections.map((s) => edit(s)),
        }
      case 'no_days_off':
        return { ...base, title: t('setup.attention.noDaysOff.title'), detail: t('setup.attention.noDaysOff.detail'), href: SCHOOL_YEAR_HREF, children: [] }
      case 'small_roster':
        return {
          ...base,
          title: t('setup.attention.smallRoster.title', { group: item.sectionNumber, ...count(item.sections) }),
          detail: t('setup.attention.smallRoster.detail', { size: n(item.groupSize) }),
          children: item.sections.map((s) => ({
            key: s.sectionId,
            title: s.name,
            subtitle: t('setup.attention.smallRoster.of', { enrolled: n(s.enrolled ?? 0), size: n(item.groupSize) }),
            href: classroomAddStudentsHref(s.sectionId),
          })),
        }
    }
  })
  return rows.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'blocker' ? -1 : 1))
}

/** The setup step each problem belongs to, so the step reads "To check" while it is open. */
export const STEP_OF: Record<AttentionItem['kind'], SetupStepId> = {
  inactive_teacher: 'classes',
  no_meetings: 'classes',
  teacher_clash: 'classes',
  small_roster: 'classes',
  untimed_period: 'day',
  no_days_off: 'year',
}

/** Problems that stop classes from running as planned; the count Today shows. */
export function blockerCount(items: readonly AttentionItem[] | undefined | null): number {
  return (items ?? []).filter((i) => i.severity === 'blocker').length
}
