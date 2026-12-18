/**
 * Activity as a table sheet: who changed what, newest first, under school-day
 * heads. Area is the presets (a teacher's extra preset is My classes); school,
 * person and how far back are dropdowns. Rows are read-only, so a row opens
 * nothing; a change with field diffs carries its own Details.
 */
import { type SheetChoice, type TableSheet } from '@edforge/ui'
import type { Translate } from '@/lib/users-access'
import { AUDIT_WHEN, type AuditArea } from '@/lib/audit-trail'
import type { AuditEntry } from './audit-items'

export interface ActivitySheetContext {
  t: Translate
  label: string
  areas: readonly AuditArea[]
  /** A teacher: My classes after the areas. */
  classes: boolean
  /** School choices, and the words for none picked; absent when the school is fixed. */
  schools?: { all: string; choices: readonly SheetChoice[] }
  /** Absent for someone who only sees their own activity. */
  people?: readonly SheetChoice[]
}

const plain = (node: unknown, fallback: string) => (typeof node === 'string' ? node : fallback)

export function activitySheet({ t, label, areas, classes, schools, people }: ActivitySheetContext): TableSheet<AuditEntry> {
  const area = (e: AuditEntry) => (e.area ? t(`audit.activity.areas.${e.area}`) : '')
  return {
    id: 'settings.activity',
    job: {
      brings: 'Who changed what, and when.',
      decides: 'Whether a change was expected.',
      next: 'Open the details of a change, or narrow by area, school or person.',
    },
    label,
    noun: t('audit.activity.noun'),
    rowId: (e) => e.id,
    lead: {
      id: 'what',
      label: t('audit.col.what'),
      name: (e) => plain(e.title, e.kind),
      cell: (e) => (
        <div className="flex min-w-0 flex-col gap-0.5" data-kind={e.kind}>
          <span className="text-sm font-medium text-text-primary">{e.title}</span>
          {e.detail && <div className="text-sm text-text-secondary">{e.detail}</div>}
        </div>
      ),
    },
    columns: [
      { id: 'area', label: t('audit.col.area'), cell: area, quiet: true, besideHidden: true },
      { id: 'when', label: t('audit.col.when'), cell: (e) => <span className="tabular-nums">{e.when}</span>, quiet: true, align: 'end' },
    ],
    phone: {
      title: (e) => e.title,
      sub: (e) => e.detail,
      value: (e) => <span className="tabular-nums">{e.when}</span>,
    },
    search: false,
    presets: {
      key: 'area',
      all: t('audit.activity.areas.all'),
      choices: areas.map((a) => ({ value: a, label: t(`audit.activity.areas.${a}`) })),
      ...(classes && { after: [{ value: 'classes', label: t('audit.activity.myClasses') }] }),
    },
    filters: [
      ...(schools && schools.choices.length > 0 ? [{ key: 'school', label: t('audit.toolbar.school'), all: schools.all, choices: schools.choices }] : []),
      ...(people ? [{ key: 'person', label: t('audit.toolbar.person'), all: t('audit.toolbar.everyone'), choices: people }] : []),
      { key: 'when', label: t('audit.toolbar.when'), all: t('audit.toolbar.anyDay'), choices: AUDIT_WHEN.map((w) => ({ value: w, label: t(`audit.toolbar.since.${w}`) })) },
    ],
    rowTap: 'none',
  }
}
