/**
 * A paper split into parts (theory / practical) on a phone: one field per part
 * in a sheet, the total, and Next student. The marks stay in the sheet's draft
 * until the page's Save.
 */
import { Button, Checkbox, Field, FormSection, Input, Sheet, StatusBadge } from '@edforge/ui'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { markRowState } from '../../../../lib/exams/marks'
import type { MarkSheet } from './useMarkSheet'

export interface MarkPartsSheetProps {
  sheet: MarkSheet
  enrollmentId: string | null
  name: string
  hasNext: boolean
  onNext: () => void
  onClose: () => void
}

export function MarkPartsSheet({ sheet, enrollmentId, name, hasNext, onNext, onClose }: MarkPartsSheetProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const p = (key: string, o?: Record<string, unknown>) => t(`examModule.phone.${key}`, o)
  const { k, paper, mp, parts, canType } = sheet
  if (!paper || !mp || !parts) return null
  const edit = enrollmentId ? sheet.edits[enrollmentId] : undefined
  const row = enrollmentId ? markRowState(edit, mp) : null
  const notTaking = row?.state === 'notTaking'
  return (
    <Sheet
      open={!!enrollmentId}
      onClose={onClose}
      closeOnBack
      title={name}
      description={p('subtitleParts', { exam: '', full: paper.maxMarks }).replace(/^ · /, '')}
      footer={
        <Button size="lg" className="w-full" onClick={hasNext ? onNext : onClose}>
          {hasNext ? p('nextStudent') : p('done')}
        </Button>
      }
    >
      {enrollmentId && (
        <FormSection footer={row && row.total !== null ? p('total', { total: formatNumber(row.total), full: formatNumber(paper.maxMarks) }) : undefined}>
          <Checkbox label={p('notTakingPart')} checked={notTaking} disabled={!canType} onChange={(ev) => sheet.setNotTaking(enrollmentId, ev.target.checked)} />
          {!notTaking && parts.map((part, i) => {
            const bad = row?.badParts.includes(part.code)
            return (
              <Field key={part.code} label={p('partLabel', { part: part.label ?? part.code, full: part.fullMarks })} error={bad ? p('upTo', { full: formatNumber(part.fullMarks) }) : undefined} readOnly={!canType}>
              <Input
                inputMode="numeric"
                enterKeyHint={i === parts.length - 1 ? 'done' : 'next'}
                autoFocus={i === 0}
                value={edit?.components?.[part.code] ?? ''}
                onChange={(ev) => {
                  const v = ev.target.value.replace(/[^\d.]/g, '')
                  sheet.setEdit(enrollmentId, (cur) => ({ components: { ...(cur?.components ?? {}), [part.code]: v } }))
                }}
              />
              </Field>
            )
          })}
          {row && row.state !== 'notMarked' && (
            <StatusBadge tone={row.state === 'passed' ? 'success' : row.state === 'notTaking' ? 'info' : row.state === 'belowPart' ? 'warning' : 'danger'} className="self-start">
              {k(`state.${row.state === 'passed' ? 'passedParts' : row.state}`)}
            </StatusBadge>
          )}
        </FormSection>
      )}
    </Sheet>
  )
}
