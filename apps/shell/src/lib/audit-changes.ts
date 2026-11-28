/**
 * Audit changes as readable "Field: before → after" lines: field labels, and
 * values in words (roles, statuses, dates in the school calendar, yes/no)
 * instead of raw JSON. Shared by every audit viewer in Settings.
 */

import { globalRoleFromServer } from '@/services/users.service'
import { formatSchoolDate, isIsoDay } from '@edforge/date-utils'
import type { Translate } from './users-access'

export interface FieldChange {
  field: string
  before?: unknown
  after?: unknown
}

export interface ChangeContext {
  t: Translate
  language: string
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** The server's `TenantUser` is the app's `StandardUser` (the users service's rule, re-exported for audit readers). */
export { globalRoleFromServer }

/** An audit snapshot (`before` or `after`) as the app reads it: `fromServer`'s global-role rule, without adding a field it lacks. */
export function auditFromServer<T extends Record<string, unknown> | undefined>(snapshot: T): T {
  if (!snapshot || !('globalRole' in snapshot)) return snapshot
  return { ...snapshot, globalRole: globalRoleFromServer(snapshot.globalRole) }
}

/** The fields that differ between two snapshots, in field-name order. A missing `before` makes every field of `after` new. */
export function changesBetween(before?: Record<string, unknown>, after?: Record<string, unknown>): FieldChange[] {
  const fields = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].sort()
  return fields.filter((field) => !same(before?.[field], after?.[field])).map((field) => ({ field, before: before?.[field], after: after?.[field] }))
}

/** A server change list (`{ field, oldValue, newValue }`), as written by the school and academic audits. */
export function fromChangeList(changes: ReadonlyArray<{ field: string; oldValue: unknown; newValue: unknown }> | undefined): FieldChange[] {
  return (changes ?? []).map((c) => ({ field: c.field, before: c.oldValue, after: c.newValue }))
}

/** "letterGradeEarned" → "Letter grade earned", "on_leave" → "On leave". */
export function humanize(token: string): string {
  const words = token
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .trim()
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function fieldLabel(field: string, t: Translate): string {
  return t(`audit.field.${field}`, { defaultValue: humanize(field) })
}

const ROLE_FIELDS = new Set(['role', 'roles', 'newRole', 'oldRole'])
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TOKEN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/
/** `ACTIVE`, `ON_LEAVE`, `Active`, `OnLeave`: a server value written in capitals. A lone capital (a letter grade) is left as it is. */
const CAPITALISED = /^(?:[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+|[A-Z][A-Z0-9]+|[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+)*)$/
const GLOBAL_ROLES = new Set(['TenantAdmin', 'TenantUser', 'StandardUser'])
/** Fields people type: a capitalised word there is a name, not a status. */
const FREE_TEXT_FIELDS = new Set([
  'firstName', 'middleName', 'lastName', 'lastSurname', 'name', 'fullName', 'title', 'description', 'reason',
  'email', 'code', 'courseCode', 'courseName', 'sectionNumber', 'rollNumber', 'letterGradeEarned',
])

/** `ON_LEAVE` and `OnLeave` → `on_leave`, the key the `audit.enum` labels use. */
function enumToken(text: string): string {
  return text.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()
}

export function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)
}

/** An internal id: never shown, so a changed link reads as "changed". */
export function isIdentifier(value: unknown): boolean {
  return typeof value === 'string' && UUID.test(value)
}

/** One value in words; nested records as "Label: value" pairs. Internal ids are left out. */
export function formatAuditValue(field: string, value: unknown, ctx: ChangeContext): string {
  const { t, language } = ctx
  if (isEmptyValue(value)) return t('audit.value.empty')
  if (typeof value === 'boolean') return t(value ? 'audit.value.yes' : 'audit.value.no')
  if (typeof value === 'number') return value.toLocaleString(language === 'ne' ? 'ne-NP' : 'en-US')
  if (Array.isArray(value)) return value.filter((item) => !isIdentifier(item)).map((item) => formatAuditValue(field, item, ctx)).join(', ')
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => !isEmptyValue(v) && !isIdentifier(v))
      .map(([k, v]) => `${fieldLabel(k, t)}: ${formatAuditValue(k, v, ctx)}`)
      .join(' · ')
  }
  const text = String(value)
  if (ROLE_FIELDS.has(field)) return t(`usersAccess.schoolRole.${text}`, { defaultValue: text })
  if (field === 'globalRole' || GLOBAL_ROLES.has(text)) {
    const role = String(globalRoleFromServer(text))
    return t(`usersAccess.globalRole.${role}`, { defaultValue: humanize(role) })
  }
  if (isIsoDay(text) || ISO_INSTANT.test(text)) return formatSchoolDate(text, 'medium', { language }) || text
  if (UUID.test(text)) return t('audit.value.linked')
  if (FREE_TEXT_FIELDS.has(field)) return text
  if (TOKEN.test(text)) return t(`audit.enum.${text}`, { defaultValue: humanize(text) })
  if (CAPITALISED.test(text)) {
    // A word on record wins. An UPPER_SNAKE code is an enum, so it reads in plain words;
    // a single capitalised word or acronym (KVS, NPR, McKenzie) stays as written.
    const token = enumToken(text)
    const word = t(`audit.enum.${token}`, { defaultValue: '' })
    if (word) return word
    return text.includes('_') ? humanize(token) : text
  }
  return text
}
