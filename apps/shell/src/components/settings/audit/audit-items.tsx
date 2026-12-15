/**
 * Audit entries as timeline items: a line saying what happened, who it was
 * about and who did it, the reason when there is one, and the changed fields
 * in words. One builder per trail: people, academic, school. The people and
 * academic items carry their instant, for Activity's day headings, and show
 * only the time; the school log keeps the full date.
 */

import type { PeopleAuditEventDto } from '@aibrains/shared-types'
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import type { FinanceAuditEvent } from '@edforge/finance-services'
import type { ActivityItem, ActivityTone } from '@edforge/ui'
import type { RecordNameOf } from '@/hooks/useRecordNames'
import { auditFromServer, changesBetween, fromChangeList, humanize, type ChangeContext } from '@/lib/audit-changes'
import { academicSubjectOf } from '@/lib/audit-subjects'
import { auditLine } from '@/lib/person-access'
import type { SchoolNameOf } from '@/lib/users-access'
import type { AuditLogEntry } from '@/services/tenant.service'
import type { AcademicAuditEventDto } from '@/types/wave1'
import { AuditDetail } from './ChangeLines'

export interface AuditItemContext extends ChangeContext {
  timeZone?: string | null
  schoolName: SchoolNameOf
  /** A user's display name, once looked up. */
  nameOf: (userId: string) => string | undefined
  /** A staff member's, student's, course's or classroom's name, once looked up. */
  recordName?: RecordNameOf
}

/** "9 Mangsir 2083 · Nov 24, 2026 · 10:42 AM": the school-calendar date and the time in the school's zone. */
export function auditWhen(at: string, ctx: Pick<AuditItemContext, 'language' | 'timeZone'>): string {
  const options = { language: ctx.language, timeZone: ctx.timeZone }
  const date = formatSchoolDate(at, 'medium', { ...options, secondary: true })
  const time = formatSchoolTime(at, options)
  return time ? `${date} · ${time}` : date
}

/** An entry on Activity: grouped under its school day, so `when` is the time alone. */
export interface AuditEntry extends ActivityItem {
  at: string
  area?: 'people' | 'academics' | 'finance' | 'signins'
}

/** "10:42 AM": the time in the school's zone, in the UI language's digits. */
export function auditTime(at: string, ctx: Pick<AuditItemContext, 'language' | 'timeZone'>): string {
  return formatSchoolTime(at, { language: ctx.language, timeZone: ctx.timeZone })
}

function actorName(kind: 'user' | 'system', userId: string, ctx: AuditItemContext): string {
  return kind === 'system' ? ctx.t('audit.system') : ctx.nameOf(userId) ?? ctx.t('audit.someone')
}

// ============================================================================
// PEOPLE (GET /audit/people)
// ============================================================================

const SIGNIN_ACTIONS = /(SIGN_IN|SIGNED_IN|LOGIN|LOGGED_IN|JOINED|INVITE_ACCEPTED)/

function subjectName(subject: PeopleAuditEventDto['subject'], ctx: AuditItemContext): string {
  const name = subject.userId ? ctx.nameOf(subject.userId) : undefined
  if (name) return name
  if (subject.staffId) return ctx.recordName?.({ kind: 'staff', id: subject.staffId }) ?? ctx.t('audit.people.aStaffMember')
  if (subject.studentId) return ctx.recordName?.({ kind: 'student', id: subject.studentId, schoolId: subject.schoolId }) ?? ctx.t('audit.people.aStudent')
  return ctx.t('audit.someone')
}

export function peopleAuditItems(events: readonly PeopleAuditEventDto[], ctx: AuditItemContext): AuditEntry[] {
  return events.map((raw) => {
    const event = { ...raw, before: auditFromServer(raw.before), after: auditFromServer(raw.after) }
    const line = auditLine(event, ctx)
    const actor = actorName(event.actor.kind, event.actor.userId, ctx)
    const subject = subjectName(event.subject, ctx)
    const isSignIn = SIGNIN_ACTIONS.test(event.action)

    let title = line.what
    if (isSignIn) {
      title = event.action.includes('JOIN')
        ? ctx.t('audit.activity.joinedSentence', { actor })
        : ctx.t('audit.activity.signedInSentence', { actor })
    } else if ((event.action === 'ROLE_ADDED' || event.action === 'ROLE_CHANGED') && typeof event.after?.role === 'string') {
      const role = ctx.t(`usersAccess.roleNames.${event.after.role}`, { defaultValue: event.after.role })
      title = ctx.t('audit.activity.roleChangedSentence', { actor, name: subject, role })
    }

    const about = ctx.t('audit.people.aboutBy', { name: subject, actor })
    return {
      id: `people:${event.auditId}`,
      kind: event.action,
      area: isSignIn ? 'signins' : 'people',
      tone: line.tone,
      title,
      at: event.occurredAt,
      when: auditTime(event.occurredAt, ctx),
      detail: <AuditDetail lines={[about, line.detail]} changes={changesBetween(event.before, event.after)} t={ctx.t} language={ctx.language} />,
    }
  })
}

// ============================================================================
// ACADEMICS (GET /academics/audit)
// ============================================================================

const ACADEMIC_ENDED = /(DROPPED|WITHDRAWN|TRANSFERRED_OUT|ARCHIVED|DEACTIVATED|CLOSED|DELETED|CLEARED|UNFINALIZED)$/
const ACADEMIC_STARTED = /(CREATED|ADMITTED|ENROLLED|ACTIVATED|IMPORTED|LINKED|GRADUATED|FINALIZED|RECORDED|APPROVED|REOPENED|SENT)$/

export function academicTone(action: string): ActivityTone {
  if (ACADEMIC_ENDED.test(action)) return 'gold'
  if (ACADEMIC_STARTED.test(action)) return 'teal'
  return 'blue'
}

/** The student "in" their classroom or course, or the one record the entry is about; undefined until a name is known. */
function academicSubjectName(event: AcademicAuditEventDto, ctx: AuditItemContext): string | undefined {
  const { studentId, sectionId, courseId } = academicSubjectOf(event.target)
  const named = (kind: 'student' | 'section' | 'course', id: string | undefined) =>
    id ? ctx.recordName?.({ kind, id, schoolId: event.schoolId }) : undefined
  const student = named('student', studentId)
  const place = named('section', sectionId) ?? named('course', courseId)
  if (student && place) return ctx.t('audit.academics.inPlace', { student, place })
  return student ?? place
}

export function academicAuditItems(events: readonly AcademicAuditEventDto[], ctx: AuditItemContext): AuditEntry[] {
  const { t } = ctx
  return events.map((event) => {
    const record = t(`audit.academics.entity.${event.target.type}`, { defaultValue: humanize(event.target.type) })
    const name = academicSubjectName(event, ctx)
    const actor = actorName('user', event.changedBy, ctx)
    const { sectionId } = academicSubjectOf(event.target)
    const place = sectionId ? ctx.recordName?.({ kind: 'section', id: sectionId, schoolId: event.schoolId }) : undefined
    const actionTitle = t(`audit.academics.action.${event.action}`, { defaultValue: humanize(event.action) })
    const title =
      event.action === 'SECTION_ATTENDANCE_RECORDED' && place
        ? t('audit.activity.tookAttendanceFor', { actor, place })
        : actionTitle
    const changes = event.changes.length > 0 ? fromChangeList(event.changes) : changesBetween(auditFromServer(event.before), auditFromServer(event.after))
    return {
      id: `academics:${event.auditId}`,
      kind: event.action,
      area: 'academics',
      tone: academicTone(event.action),
      title,
      at: event.changedAt,
      when: auditTime(event.changedAt, ctx),
      detail: (
        <AuditDetail
          lines={[name ? t('audit.recordOfBy', { record, name, actor }) : t('audit.recordBy', { record, actor }), event.reason && t('audit.reason', { reason: event.reason })]}
          changes={changes}
          t={ctx.t}
          language={ctx.language}
        />
      ),
    }
  })
}

// ============================================================================
// FINANCE (GET /finance/audit/bulk-export)
// ============================================================================

const FINANCE_EVENT_KEY: Record<string, string> = {
  'finance.bulk_export.requested': 'audit.activity.financeEvents.bulkExportRequested',
  'finance.bulk_export.started': 'audit.activity.financeEvents.bulkExportStarted',
  'finance.bulk_export.succeeded': 'audit.activity.financeEvents.bulkExportSucceeded',
  'finance.bulk_export.failed': 'audit.activity.financeEvents.bulkExportFailed',
  'finance.bulk_export.url_minted': 'audit.activity.financeEvents.bulkExportDownloaded',
  'finance.opening_balance.set': 'audit.activity.financeEvents.openingBalanceSet',
  'finance.opening_balance.revised': 'audit.activity.financeEvents.openingBalanceRevised',
  'finance.bulk_generate.started': 'audit.activity.financeEvents.bulkGenerateStarted',
  'finance.bulk_generate.succeeded': 'audit.activity.financeEvents.bulkGenerateSucceeded',
  'finance.bulk_generate.failed': 'audit.activity.financeEvents.bulkGenerateFailed',
  'finance.agreement.bypassed': 'audit.activity.financeEvents.agreementBypassed',
}

export function financeAuditItems(events: readonly FinanceAuditEvent[], ctx: AuditItemContext): AuditEntry[] {
  const { t } = ctx
  return events.map((event) => {
    const actor = actorName('user', event.operatorId, ctx)
    const key = FINANCE_EVENT_KEY[event.eventType] ?? 'audit.activity.financeEvents.fallback'
    const title = t(key, { actor, count: event.documentCount ?? 0 })
    const school = ctx.schoolName(event.schoolId)
    const tone: ActivityTone = event.eventType.endsWith('.failed')
      ? 'red'
      : event.eventType === 'finance.agreement.bypassed'
        ? 'gold'
        : 'teal'
    return {
      id: `finance:${event.eventId}`,
      kind: event.eventType,
      area: 'finance',
      tone,
      title,
      at: event.occurredAt,
      when: auditTime(event.occurredAt, ctx),
      detail: <AuditDetail lines={[school ? t('audit.by', { actor }) + ` · ${school}` : t('audit.by', { actor })]} changes={[]} t={ctx.t} language={ctx.language} />,
    }
  })
}

// ============================================================================
// SCHOOL (GET /schools/:schoolId/audit-log)
// ============================================================================

const SCHOOL_TONE: Record<string, ActivityTone> = {
  create: 'teal',
  update: 'blue',
  delete: 'red',
  status_change: 'gold',
  version_change: 'violet',
  exam_dates_updated: 'blue',
}

export function schoolAuditItems(entries: readonly AuditLogEntry[], ctx: AuditItemContext): ActivityItem[] {
  const { t } = ctx
  return entries.map((entry) => {
    const entity = t(`audit.school.entity.${entry.targetEntity}`, { defaultValue: humanize(entry.targetEntity.toLowerCase()) })
    const actor = entry.changedByName || actorName('user', entry.changedBy, ctx)
    return {
      id: entry.auditId,
      kind: entry.action,
      tone: SCHOOL_TONE[entry.action] ?? 'blue',
      title: t(`audit.school.action.${entry.action}`, { entity, defaultValue: `${entity}: ${humanize(entry.action)}` }),
      when: auditWhen(entry.changedAt, ctx),
      detail: (
        <AuditDetail
          lines={[t('audit.by', { actor }), entry.severity === 'high' && t('audit.school.important'), entry.reason && t('audit.reason', { reason: entry.reason })]}
          changes={fromChangeList(entry.changes)}
          t={ctx.t}
          language={ctx.language}
        />
      ),
    }
  })
}
