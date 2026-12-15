/**
 * The Staff list as a ListSpec (#790 S8-03, P-2 Staff board): Person, Today,
 * Classrooms, Set up and Login. Classrooms and Set up give way on a tablet
 * (priority 3), Login gives way to Quick look (priority 2). Staff who do not
 * lead the school see the directory: Person and Today only.
 *
 * The phone keeps its own rows (PhoneStaff: the sign-in sections and the
 * Invite / Remind pills) and the same 25-row page in the URL.
 */
import type { FieldSpec, ListSpec, PresenceSummaryItem } from '@edforge/ui'
import type { PersonRow } from '../../lib/people'
import { TodayChip } from '../people-ui/parts'
import { StaffClassrooms, StaffLogin, StaffPerson, StaffSetUp } from './staff-cells'

/** The record's own page, under the People base path. */
export const staffHref = (row: Pick<PersonRow, 'id'>) => `/people/staff/${encodeURIComponent(row.id)}`

type T = (key: string, options?: Record<string, unknown>) => string

export function staffListSpec(t: T, opts: { today: string; directory: boolean; presenceByUserId?: Record<string, PresenceSummaryItem> }): ListSpec<PersonRow> {
  const fields: FieldSpec<PersonRow>[] = [
    {
      id: 'person',
      label: t('staffList.table.person'),
      value: (r) => {
        const uid = r.staff.userId ?? r.id
        return <StaffPerson row={r} presence={opts.presenceByUserId?.[uid]} />
      },
      text: (r) => r.name,
      card: 'title',
      priority: 1,
    },
    { id: 'today', label: t('staffList.table.today'), value: (r) => <TodayChip today={r.today} />, text: (r) => r.today.kind, card: 'trailing', priority: 1 },
  ]
  if (!opts.directory) {
    fields.push(
      { id: 'classrooms', label: t('staffList.table.classrooms'), value: (r) => <StaffClassrooms row={r} />, text: (r) => String(r.teaching.classrooms.length), card: 'none', priority: 3 },
      { id: 'setUp', label: t('staffList.table.setUp'), value: (r) => <StaffSetUp row={r} />, text: (r) => `${r.ready}/${r.readyOf}`, card: 'none', priority: 3 },
      { id: 'login', label: t('staffList.table.login'), value: (r) => <StaffLogin row={r} today={opts.today} />, text: (r) => r.login, card: 'none', priority: 2 },
    )
  }
  return {
    id: 'people.staff',
    fields,
    rowId: (r) => r.id,
    rowHref: staffHref,
    quickLook: { width: 384 },
    empty: { title: t('staffList.empty.none') },
  }
}
