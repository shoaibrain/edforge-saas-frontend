import type { ReactNode } from 'react'
import type { School } from '@edforge/types'
import { StatusWord, Who, type SheetChoice, type TableSheet } from '@edforge/ui'
import { monogramOf } from '@/lib/shell-people'
import { SCHOOL_STATUS_TONE } from '@/lib/settings/school-status'

type Translate = (key: string, opts?: Record<string, unknown>) => string

export interface OrgRow {
  id: string
  name: string
  school: School | undefined
  leaId: string | null
  leaName: string | null
}

export const ORG_STATUSES = ['active', 'setup', 'suspended', 'inactive', 'closed'] as const

function Face({ name }: { name: string }) {
  return (
    <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-background-tertiary text-xs font-semibold text-text-secondary">
      {monogramOf(name)}
    </span>
  )
}

export function organizationSheet({ t, local, localLabel, districts, move }: { t: Translate; local: string; localLabel: string; districts: readonly SheetChoice[]; move: (row: OrgRow) => ReactNode }): TableSheet<OrgRow> {
  const status = (r: OrgRow) => (r.school ? <StatusWord tone={SCHOOL_STATUS_TONE[r.school.status] ?? 'neutral'} label={t(`organization.page.statuses.${r.school.status}`)} /> : '—')
  return {
    id: 'settings.organization.admin',
    job: {
      brings: 'Every school, under the district it reports through.',
      decides: 'Which district a school belongs to, and whether a district is still right.',
      next: 'Open a school, or move it to another district from the row.',
    },
    label: t('organization.page.list'),
    noun: t('organization.page.noun'),
    rowId: (r) => r.id,
    lead: {
      id: 'school',
      label: t('organization.page.school'),
      name: (r) => r.name,
      cell: (r) => <Who face={<Face name={r.name} />} name={r.name} />,
    },
    columns: [
      { id: 'code', label: t('organization.page.code'), cell: (r) => r.school?.code ?? '—', quiet: true },
      { id: 'status', label: t('organization.page.status'), cell: status },
    ],
    phone: { face: (r) => <Face name={r.name} />, title: (r) => r.name, sub: (r) => r.leaName ?? undefined, value: status },
    card: { who: (r) => <Who face={<Face name={r.name} />} name={r.name} sub={r.school?.code} />, foot: status },
    search: { placeholder: t('organization.page.findPlaceholder', { local }), label: t('organization.page.find') },
    presets: {
      key: 'status',
      all: t('organization.page.all'),
      choices: ORG_STATUSES.map((s) => ({ value: s, label: t(`organization.page.statuses.${s}`) })),
    },
    filters: [{ key: 'district', label: localLabel, all: t('organization.page.all'), choices: districts }],
    action: { id: 'move', label: t('organization.page.actions'), cell: move },
    rowTap: 'record',
  }
}
