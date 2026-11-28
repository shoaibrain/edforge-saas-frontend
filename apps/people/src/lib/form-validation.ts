/**
 * react-hook-form resolver for the legacy staff-profile modals (assign to
 * school, edit assignment, leave, credential, training).
 *
 * Three jobs the plain `zodResolver(schema)` doesn't do:
 *
 * 1. **Blank optionals are omitted.** Inputs and selects hold `''` when
 *    empty, and `''` fails `z.string().uuid().optional()` ("Invalid uuid") or
 *    `dateSchema.optional()` ("Date must be in YYYY-MM-DD format"). Blank
 *    strings, `NaN` from empty number inputs and objects left with no
 *    values are dropped before validation, so optional fields pass and the
 *    submitted body leaves them out. A blank required field then fails as
 *    missing, which maps to "Required" / "Pick a …".
 * 2. **Plain error copy.** Zod's raw messages ("Invalid enum value.
 *    Expected 'teacher' | … received ''") become short translated text.
 * 3. **End before start** is caught in the form for the date pairs given.
 */

import { toNestErrors, validateFieldsNatively } from '@hookform/resolvers'
import type { FieldError, FieldValues, Resolver } from 'react-hook-form'
import type { ZodIssue, ZodTypeAny } from 'zod'
import type { useTranslation } from '@edforge/i18n'

type T = ReturnType<typeof useTranslation>['t']

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof File)

const isBlank = (v: unknown) =>
  (typeof v === 'string' && v.trim() === '') || (typeof v === 'number' && Number.isNaN(v))

const REMOVE = Symbol('remove')

function clean(value: unknown): unknown {
  if (isBlank(value) || value === undefined) return REMOVE
  if (Array.isArray(value)) {
    return value.map(clean).filter((v) => v !== REMOVE)
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [key, v] of Object.entries(value)) {
      const next = clean(v)
      if (next !== REMOVE) out[key] = next
    }
    return Object.keys(out).length > 0 ? out : REMOVE
  }
  return value
}

/**
 * Copy of `values` without blank strings, `NaN`, `undefined` and objects left
 * empty by that. `false`, `0` and `null` are kept.
 */
export function stripBlankValues<V extends Record<string, unknown>>(values: V): Partial<V> {
  const out = clean(values)
  return (out === REMOVE ? {} : out) as Partial<V>
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const DATE_MESSAGE = /YYYY-MM-DD|invalid date|year must be between/i
const ORDER_MESSAGE = /on or after/i

function readPath(values: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((node, key) => (isPlainObject(node) ? node[key] : undefined), values)
}

/** "Pick a date" for date-named fields, otherwise "Required". */
function missingMessage(path: string, t: T, pick?: Record<string, string>): string {
  if (pick?.[path]) return pick[path]
  if (/date$/i.test(path)) return t('formErrors.pickDate')
  return t('formErrors.required')
}

/** Short, translated text for one Zod issue. */
export function friendlyIssueMessage(issue: ZodIssue, t: T, pick?: Record<string, string>): string {
  const path = issue.path.join('.')
  switch (issue.code) {
    case 'invalid_type':
      if (issue.received === 'undefined' || issue.received === 'null') return missingMessage(path, t, pick)
      if (issue.received === 'nan') return t('formErrors.number')
      if (issue.expected === 'integer') return t('formErrors.wholeNumber')
      return t('formErrors.invalid')
    case 'invalid_enum_value':
    case 'invalid_literal':
    case 'invalid_union':
      return pick?.[path] ?? t('formErrors.pickOne')
    case 'invalid_string':
      if (issue.validation === 'uuid' || issue.validation === 'cuid') return pick?.[path] ?? t('formErrors.pickOne')
      if (issue.validation === 'url') return t('formErrors.url')
      if (issue.validation === 'email') return t('formErrors.email')
      if (DATE_MESSAGE.test(issue.message)) return t('formErrors.pickDate')
      return t('formErrors.invalid')
    case 'too_small':
      if (issue.type === 'string') {
        return Number(issue.minimum) <= 1 ? missingMessage(path, t, pick) : t('formErrors.tooShort', { min: Number(issue.minimum) })
      }
      if (issue.type === 'number') return t('formErrors.min', { min: Number(issue.minimum) })
      if (issue.type === 'array') return missingMessage(path, t, pick)
      return t('formErrors.invalid')
    case 'too_big':
      if (issue.type === 'string') return t('formErrors.tooLong', { max: Number(issue.maximum) })
      if (issue.type === 'number') return t('formErrors.max', { max: Number(issue.maximum) })
      return t('formErrors.invalid')
    case 'invalid_date':
      return t('formErrors.pickDate')
    case 'custom':
      if (ORDER_MESSAGE.test(issue.message)) return t('formErrors.endBeforeStart')
      if (DATE_MESSAGE.test(issue.message)) return t('formErrors.pickDate')
      return issue.message
    default:
      return t('formErrors.invalid')
  }
}

export interface FriendlyResolverOptions {
  t: T
  /** Field-specific copy for a missing / unpicked value, e.g. `{ role: t('formErrors.pickRole') }`. */
  pick?: Record<string, string>
  /** `[start, end]` field pairs; `end` before `start` errors on `end`. */
  dateOrder?: ReadonlyArray<readonly [string, string]>
}

/**
 * `zodResolver` replacement: strips blank values, validates, maps messages to
 * plain copy and checks the given date pairs. On success `values` is the
 * schema's parse of the stripped values, so blank optionals are absent.
 */
export function friendlyZodResolver<V extends FieldValues>(
  schema: ZodTypeAny,
  { t, pick, dateOrder = [] }: FriendlyResolverOptions,
): Resolver<V> {
  return async (values, _context, options) => {
    const cleaned = stripBlankValues(values as Record<string, unknown>)
    const result = await schema.safeParseAsync(cleaned)
    const flat: Record<string, FieldError> = {}
    const add = (path: string, issue: Pick<FieldError, 'type' | 'message'>) => {
      const key = path || 'root'
      if (!flat[key]) flat[key] = issue as FieldError
    }

    if (!result.success) {
      for (const issue of result.error.issues) {
        add(issue.path.join('.'), { type: issue.code, message: friendlyIssueMessage(issue, t, pick) })
      }
    }
    for (const [start, end] of dateOrder) {
      const from = readPath(cleaned, start)
      const to = readPath(cleaned, end)
      if (typeof from === 'string' && typeof to === 'string' && ISO_DAY.test(from) && ISO_DAY.test(to) && to < from) {
        // Replace the schema's own wording for the same check, if any.
        flat[end] = { type: 'custom', message: t('formErrors.endBeforeStart') } as FieldError
      }
    }

    if (Object.keys(flat).length > 0) {
      return { values: {}, errors: toNestErrors(flat, options) }
    }
    if (options.shouldUseNativeValidation) validateFieldsNatively({}, options)
    return { values: (result.success ? result.data : cleaned) as V, errors: {} }
  }
}
