import type { AttentionItem, AttentionSection } from '@/services/setup-attention.service'
import type { SetupStepId } from '@/components/scheduling/setup-steps'

export const SETUP_HREF = '/academics/setup'
export const SCHOOL_DAY_HREF = '/academics/setup/day'
export const SCHOOL_YEAR_HREF = '/academics/setup/year'
/** The year planner with a new holiday open. */
export const ADD_HOLIDAY_HREF = '/academics/setup/year?panel=holidays&select=holiday:new'
/** Where the school's PAN and VAT (printed on receipts) are set: the profile opens the receipt details with PAN focused. */
export const SCHOOL_PROFILE_HREF = '/settings/school?edit=tax'
/** Where the school's grading policies and pass mark are set. */
export const GRADING_POLICIES_HREF = '/academics/classrooms?tab=policies'
export const examHref = (examId: string) => `/academics/exams/${examId}`

/** Where a classroom's teacher, staff and weekly periods are changed. */
export const classroomEditHref = (sectionId: string) => `/academics/classrooms/${sectionId}/edit`
/**
 * A walk through several classrooms' edit pages: it opens the first with the
 * step to change in view, and after each save the next one (#1068).
 */
export const guidedEditHref = (sectionIds: readonly string[], focus: 'teachers' | 'week') =>
  `${classroomEditHref(sectionIds[0]!)}?focus=${focus}${sectionIds.length > 1 ? `&queue=${sectionIds.join(',')}` : ''}`
/** Where students are added to a classroom. */
export const classroomAddStudentsHref = (sectionId: string) => `/academics/classrooms/${sectionId}?tab=people&mode=add`

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface AttentionAction {
  label: string
  href: string
}

export interface AttentionChild {
  key: string
  title: string
  subtitle?: string
  /** What the admin can do to this classroom, first one first. */
  actions: AttentionAction[]
}

export interface AttentionRow {
  /** Stable while the problem lasts, so "Leave as is" and progress survive a reload. */
  key: string
  kind: AttentionItem['kind']
  severity: AttentionItem['severity']
  title: string
  detail: string
  /** The next step, as a button that opens the exact screen or field. */
  action: AttentionAction
  /** Each classroom the problem touches, with its own way to fix it. */
  children: AttentionChild[]
  /** A `check` the school may keep on purpose: it can leave it as is. */
  mayLeave: boolean
}

/** One identity per problem that does not change as its classrooms are fixed one by one. */
export function attentionKey(item: AttentionItem): string {
  switch (item.kind) {
    case 'inactive_teacher':
      return `inactive_teacher:${item.staffId}`
    case 'teacher_clash':
      return `teacher_clash:${item.staffId}|${item.periodName ?? ''}|${[...item.weekdays].sort().join(',')}`
    case 'untimed_period':
      return `untimed_period:${item.classPeriodId}|${item.bellScheduleId ?? ''}`
    case 'no_days_off':
      return `no_days_off:${item.academicYearId}`
    case 'small_roster':
      return `small_roster:${item.sectionNumber}|${item.sections.map((s) => s.sectionId).sort().join(',')}`
    case 'grading_unconfirmed':
      return `grading_unconfirmed:${item.policyId ?? ''}`
    case 'exam_not_ready':
      return `exam_not_ready:${item.examId}`
    default:
      return item.kind
  }
}

/** The problems the admin still has to act on: one per card, without the ones the school left as is. */
export function openAttention(items: readonly AttentionItem[], left: ReadonlySet<string>): AttentionItem[] {
  return groupClashes(items).filter((item) => !(item.severity === 'check' && left.has(attentionKey(item))))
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
  const ids = (sections: readonly AttentionSection[]) => sections.map((s) => s.sectionId)
  const act = (key: string, href: string, values?: Record<string, unknown>): AttentionAction => ({ label: t(`setup.attention.do.${key}`, values), href })
  const changeTeacher = (s: AttentionSection) => act('changeTeacher', guidedEditHref([s.sectionId], 'teachers'))
  const changeTime = (s: AttentionSection) => act('changeTime', guidedEditHref([s.sectionId], 'week'))
  const child = (s: AttentionSection, actions: AttentionAction[], subtitle?: string): AttentionChild => ({ key: s.sectionId, title: s.name, actions, ...(subtitle && { subtitle }) })
  const rows = groupClashes(items).map((item): AttentionRow => {
    const base = { key: attentionKey(item), kind: item.kind, severity: item.severity, mayLeave: item.severity === 'check' }
    switch (item.kind) {
      case 'inactive_teacher': {
        const status = t(`setup.attention.status.${STATUSES.has(item.employmentStatus) ? item.employmentStatus : 'inactive'}`)
        return {
          ...base,
          title: t('setup.attention.inactive.title', { name: item.staffName ?? t('setup.attention.aTeacher'), status, ...count(item.sections) }),
          detail: t('setup.attention.inactive.detail'),
          action: act('chooseTeachers', guidedEditHref(ids(item.sections), 'teachers'), count(item.sections)),
          children: item.sections.map((s) => child(s, [changeTeacher(s)])),
        }
      }
      case 'untimed_period':
        return {
          ...base,
          title: t('setup.attention.untimed.title', { period: item.periodName ?? t('setup.attention.aPeriod'), bell: item.bellName ?? t('setup.attention.theBell') }),
          detail: t('setup.attention.untimed.detail', count(item.sections)),
          action: act('openBell', SCHOOL_DAY_HREF, { bell: item.bellName ?? t('setup.attention.theBell') }),
          children: item.sections.map((s) => child(s, [changeTime(s)])),
        }
      case 'teacher_clash': {
        const name = item.staffName ?? t('setup.attention.aTeacher')
        const list = item.sections.map((s) => s.name).join(', ')
        return {
          ...base,
          title: t('setup.attention.clash.title', { name, period: item.periodName ?? t('setup.attention.aPeriod'), ...count(item.sections) }),
          // A co-teacher or support teacher in two classes may be how the school planned it: ask, don't tell (#1062).
          detail: t(item.severity === 'blocker' ? 'setup.attention.clash.detail' : 'setup.attention.clash.detailCheck', { name, list }),
          action: act('reviewClasses', guidedEditHref(ids(item.sections), 'teachers'), count(item.sections)),
          children: item.sections.map((s) => child(s, [changeTeacher(s), changeTime(s)])),
        }
      }
      case 'no_meetings':
        return {
          ...base,
          title: t('setup.attention.noMeetings.title', count(item.sections)),
          detail: t('setup.attention.noMeetings.detail'),
          action: act('addPeriods', guidedEditHref(ids(item.sections), 'week'), count(item.sections)),
          children: item.sections.map((s) => child(s, [act('addPeriodsOne', guidedEditHref([s.sectionId], 'week'))])),
        }
      case 'no_teacher':
        return {
          ...base,
          title: t('setup.attention.noTeacher.title', count(item.sections)),
          detail: t('setup.attention.noTeacher.detail'),
          action: act('chooseTeachers', guidedEditHref(ids(item.sections), 'teachers'), count(item.sections)),
          children: item.sections.map((s) => child(s, [act('chooseTeachers', guidedEditHref([s.sectionId], 'teachers'), { count: 1, n: n(1) })])),
        }
      case 'no_days_off':
        return { ...base, title: t('setup.attention.noDaysOff.title'), detail: t('setup.attention.noDaysOff.detail'), action: act('addHolidays', ADD_HOLIDAY_HREF), children: [] }
      case 'small_roster':
        return {
          ...base,
          title: t('setup.attention.smallRoster.title', { group: item.sectionNumber, ...count(item.sections) }),
          detail: t('setup.attention.smallRoster.detail', { group: item.sectionNumber, size: n(item.groupSize) }),
          action: act('addStudents', classroomAddStudentsHref(item.sections[0]!.sectionId), { name: item.sections[0]!.name }),
          children: item.sections.map((s) =>
            child(s, [act('addStudentsOne', classroomAddStudentsHref(s.sectionId))], t('setup.attention.smallRoster.of', { enrolled: n(s.enrolled ?? 0), size: n(item.groupSize) })),
          ),
        }
      case 'tax_ids': {
        const which = item.pan !== 'ok' && item.vat === 'placeholder' ? 'both' : item.pan !== 'ok' ? 'pan' : 'vat'
        return {
          ...base,
          title: t(`setup.attention.taxIds.title.${which}`),
          detail: t(item.pan === 'missing' ? 'setup.attention.taxIds.detailMissing' : 'setup.attention.taxIds.detail'),
          action: act('enterTaxIds', SCHOOL_PROFILE_HREF),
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
          action: act('reviewGrading', GRADING_POLICIES_HREF),
          children: [],
        }
      case 'exam_not_ready':
        return {
          ...base,
          title: t(item.papers === 0 ? 'setup.attention.exam.noPapers' : 'setup.attention.exam.draft', { exam: item.examName, date: date(item.startDate) }),
          detail: t(item.papers === 0 ? 'setup.attention.exam.noPapersDetail' : 'setup.attention.exam.draftDetail'),
          action: act(item.papers === 0 ? 'addPapers' : 'openExam', examHref(item.examId), { exam: item.examName }),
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
  no_teacher: 'classes',
  teacher_clash: 'classes',
  small_roster: 'classes',
  untimed_period: 'day',
  no_days_off: 'year',
}
