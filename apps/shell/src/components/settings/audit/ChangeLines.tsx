/**
 * What an audit entry changed, one "Field: before → after" line per field,
 * with a field set from nothing shown as "Field: value". Long lists fold
 * after a few lines. AuditDetail puts the entry's own lines (who, why) above.
 */

import { useState } from 'react'
import { Button } from '@edforge/ui'
import { fieldLabel, formatAuditValue, isEmptyValue, isIdentifier, type ChangeContext, type FieldChange } from '@/lib/audit-changes'

const FOLDED_AFTER = 6

export function ChangeLines({ changes, t, language }: { changes: readonly FieldChange[] } & ChangeContext) {
  const [open, setOpen] = useState(false)
  if (changes.length === 0) return null
  const ctx = { t, language }
  const shown = open ? changes : changes.slice(0, FOLDED_AFTER)
  return (
    <ul className="flex flex-col gap-0.5" aria-label={t('audit.changes')}>
      {shown.map((change) => (
        <li key={change.field} className="break-words">
          <span className="font-medium text-[rgb(var(--text-secondary))]">{fieldLabel(change.field, t)}:</span>{' '}
          {isIdentifier(change.before) || isIdentifier(change.after) ? (
            <span className="text-[rgb(var(--text-primary))]">{t(isEmptyValue(change.before) ? 'audit.value.linkSet' : 'audit.value.linkChanged')}</span>
          ) : (
            <>
              {!isEmptyValue(change.before) && (
                <>
                  <span className="text-[rgb(var(--text-tertiary))]">{formatAuditValue(change.field, change.before, ctx)}</span>
                  <span aria-hidden="true"> → </span>
                  <span className="sr-only"> {t('audit.changedTo')} </span>
                </>
              )}
              <span className="text-[rgb(var(--text-primary))]">{formatAuditValue(change.field, change.after, ctx)}</span>
            </>
          )}
        </li>
      ))}
      {changes.length > FOLDED_AFTER && !open && (
        <li>
          <Button variant="link" size="sm" className="h-auto px-0" onClick={() => setOpen(true)}>
            {t('audit.moreChanges', { count: changes.length - FOLDED_AFTER })}
          </Button>
        </li>
      )}
    </ul>
  )
}

export function AuditDetail({ lines, changes, t, language }: { lines: Array<string | undefined | false>; changes: readonly FieldChange[] } & ChangeContext) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-1">
      {lines.filter(Boolean).map((line) => (
        <p key={line as string}>{line}</p>
      ))}
      {changes.length > 0 && (
        <div>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto px-0 text-xs"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? t('audit.activity.hideDetails') : t('audit.activity.details')}
          </Button>
          {open && <ChangeLines changes={changes} t={t} language={language} />}
        </div>
      )}
    </div>
  )
}
