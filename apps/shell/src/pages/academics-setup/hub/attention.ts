import type { AttentionItem, AttentionSection } from '@/services/setup-attention.service'
import type { SetupStepId } from '@/components/scheduling/setup-steps'

export const SCHOOL_DAY_HREF = '/academics/setup/day'
export const SCHOOL_YEAR_HREF = '/academics/setup/year'
/** Where the school's PAN and VAT (printed on receipts) are set. */
export const SCHOOL_PROFILE_HREF = '/settings/school'
/** Where the school's grading policies and pass mark are set. */
export const GRADING_POLICIES_HREF = '/academics/classrooms?tab=policies'
export const examHref = (examId: string) => `/academics/exams/${examId}`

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
export function attentionRows(
  items: readonly AttentionItem[],
  t: Translate,
  n: (value: number) => string,
  date: (iso: string) => string = (iso) => iso,
): AttentionRow[] {
  const count = (sections: readonly AttentionSection[]) => ({ count: sections.length, n: n(sections.length) })
  const edit = (s: AttentionSection, subtitle?: string): AttentionChild => ({ key: s.sectionId, title: s.name, href: classroomEditHref(s.sectionId), ...(subtitle && { subtitle }) })
  const rows = groupClashes(items).map((item, i): AttentionRow => {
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
      case 'teacher_clash': {
        const name = item.staffName ?? t('setup.attention.aTeacher')
        const list = item.sections.map((s) => s.name).join(', ')
        return {
          ...base,
          title: t('setup.attention.clash.title', { name, period: item.periodName ?? t('setup.attention.aPeriod'), ...count(item.sections) }),
          // A co-teacher or support teacher in two classes may be how the school planned it: ask, don't tell (#1062).
          detail: t(item.severity === 'blocker' ? 'setup.attention.clash.detail' : 'setup.attention.clash.detailCheck', { name, list }),
          children: item.sections.map((s) => edit(s)),
        }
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
          detail: t('setup.attention.smallRoster.detail', { group: item.sectionNumber, size: n(item.groupSize) }),
          children: item.sections.map((s) => ({
            key: s.sectionId,
            title: s.name,
            subtitle: t('setup.attention.smallRoster.of', { enrolled: n(s.enrolled ?? 0), size: n(item.groupSize) }),
            href: classroomAddStudentsHref(s.sectionId),
          })),
        }
      case 'tax_ids': {
        const which = item.pan !== 'ok' && item.vat === 'placeholder' ? 'both' : item.pan !== 'ok' ? 'pan' : 'vat'
        return {
          ...base,
          title: t(`setup.attention.taxIds.title.${which}`),
          detail: t(item.pan === 'missing' ? 'setup.attention.taxIds.detailMissing' : 'setup.attention.taxIds.detail'),
          href: SCHOOL_PROFILE_HREF,
          children: [],
        }
      }
      case 'grading_unconfirmed':
        return {
          ...base,
          title: t('setup.attention.grading.title'),
          detail:
            item.passMark === null
              ? t('setup.attention.grading.detailNone')
              : t('setup.attention.grading.detail', { mark: n(item.passMark) }),
          href: GRADING_POLICIES_HREF,
          children: [],
        }
      case 'exam_not_ready':
        return {
          ...base,
          title: t(item.papers === 0 ? 'setup.attention.exam.noPapers' : 'setup.attention.exam.draft', { exam: item.examName, date: date(item.startDate) }),
          detail: t(item.papers === 0 ? 'setup.attention.exam.noPapersDetail' : 'setup.attention.exam.draftDetail'),
          href: examHref(item.examId),
          children: [],
        }
    }
  })
  return rows.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'blocker' ? -1 : 1))
}

type Clash = Extract<AttentionItem, { kind: 'teacher_clash' }>

/**
 * The server reports a clash per pair of classes; one teacher in three
 * classes at one period is one problem, so pairs with the same teacher,
 * period and days become one item listing every class (#1062).
 */
export function groupClashes(items: readonly AttentionItem[]): AttentionItem[] {
  const groups = new Map<string, Clash>()
  const out: AttentionItem[] = []
  for (const item of items) {
    if (item.kind !== 'teacher_clash') {
      out.push(item)
      continue
    }
    const key = `${item.staffId}|${item.periodName ?? ''}|${[...item.weekdays].sort().join(',')}`
    const group = groups.get(key)
    if (!group) {
      const copy: Clash = { ...item, sections: [...item.sections] }
      groups.set(key, copy)
      out.push(copy)
      continue
    }
    for (const s of item.sections) if (!group.sections.some((g) => g.sectionId === s.sectionId)) group.sections.push(s)
    if (item.severity === 'blocker') group.severity = 'blocker'
  }
  return out
}

/** The setup step a problem belongs to, so the step reads "To check" while it is open; money and exams belong to none. */
export const STEP_OF: Partial<Record<AttentionItem['kind'], SetupStepId>> = {
  inactive_teacher: 'classes',
  no_meetings: 'classes',
  teacher_clash: 'classes',
  small_roster: 'classes',
  untimed_period: 'day',
  no_days_off: 'year',
}
