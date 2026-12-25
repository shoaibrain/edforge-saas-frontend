/**
 * S3 Families on a phone (/students?tab=families, #717 plan §4 B2). The
 * school's households from the family list (one read, the same one the
 * Students screen counts), and the server's family search once two
 * characters are typed. A row pushes the family.
 *
 * It never drains the student roster: how many students each household has
 * and who can be reached need a read per family or the whole roster, so the
 * list shows each family's primary contact instead, and the reach group
 * waits for guardian contact flags from the server (plan §5.1).
 */
import { useMemo, useState } from 'react'
import { Avatar, AvatarStack, Button, EmptyState, GroupedList, ListRow, MobilePageFrame, SearchBar } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { familyContactId } from '@edforge/types'
import { useAcademicsI18n, usePhoneNumber } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useCanListFamilies, useFamilies, useFamilySearch } from '../../../../hooks/useFamily'
import { useDebounce } from '../../../../hooks/useDebounce'
import { childGrades, familyContact, familySearchViews } from '../../../../lib/school/families'
import { gradesLabel } from '../../../../lib/school/classrooms'
import type { FamilyListItem } from '../../../../services/academics.service'
import { GuardianContactMarker } from '../../../students/profile/GuardianContactMarker'
import { usePush } from './push'

export const FAMILY_LIST = { limit: 200, include: 'members' } as const
const WARN = 'text-[rgb(var(--state-warning-fg))]'

function ContactPhone({ family, noPhone }: { family: FamilyListItem; noPhone: string }) {
  if (!family.primaryContact.phone) return <span className={WARN}>{noPhone}</span>
  const contact = familyContact(family.primaryContact, familyContactId(family), family.guardians, family.children?.length ?? 0)
  return contact.phone ?? <GuardianContactMarker guardian={contact.restricted ?? { contactMasked: contact.masked }} />
}

export function PhoneFamilies() {
  const { t } = useAcademicsI18n()
  // Upright, counts in the UI language's digits (P9); on its side as before.
  const formatNumber = usePhoneNumber()
  const push = usePush()
  const schoolId = useActiveSchoolId() || ''
  const allowed = useCanListFamilies(schoolId)
  const families = useFamilies(schoolId, FAMILY_LIST)
  const [query, setQuery] = useState('')
  const term = useDebounce(query.trim(), 300)
  const searching = term.length >= 2
  const found = useFamilySearch(schoolId, term, { enabled: searching })
  const hits = useMemo(() => familySearchViews(found.data?.pages.flatMap((p) => p.items) ?? []), [found.data])
  const rows = useMemo(() => [...(families.data?.items ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [families.data])
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.families.${key}`, o)

  const count = rows.length
  const subtitle = families.data ? k(families.data.hasMore ? 'householdsMore' : 'households', { count, value: formatNumber(count) }) : undefined
  const off = !allowed || families.isError
  const state = !off && families.isLoading ? 'loading' : 'ready'

  return (
    <MobilePageFrame
      title={k('title')}
      subtitle={subtitle}
      chrome="pushed"
      back={{ label: k('back'), ...push({ to: '/students', search: {} }) }}
      state={state}
      accessory={off ? undefined : <SearchBar value={query} onChange={setQuery} placeholder={k('search')} />}
    >
      {off ? (
        <EmptyState size="card" title={k('offTitle')} description={k('offBody')} />
      ) : searching && !found.isLoading ? (
        found.isError ? (
          <EmptyState
            size="card"
            title={t('school.students.families.searchFailed', { reason: found.error.message })}
            action={<Button variant="outline" onClick={() => void found.refetch()}>{t('school.students.families.retry')}</Button>}
          />
        ) : hits.length === 0 ? (
          <EmptyState size="card" title={t('school.students.families.noMatch')} />
        ) : (
          <>
            <GroupedList header={k('matches')}>
              {hits.map((f) => (
                <ListRow
                  key={f.familyId}
                  leading={<AvatarStack people={f.children.map((c) => ({ name: `${c.firstName} ${c.lastName}`, src: personPicture('student', c.studentId) }))} max={2} label={f.name} />}
                  title={f.name}
                  subtitle={
                    f.inFamily === false
                      ? t('school.students.families.notInFamily')
                      : [k('children', { count: f.children.length, value: formatNumber(f.children.length) }), f.children.length ? gradesLabel(childGrades(f.children), t) : ''].filter(Boolean).join(' · ')
                  }
                  {...(f.inFamily === false && f.children[0]
                    ? push({ to: '/students/$studentId', params: { studentId: f.children[0].studentId } })
                    : push({ to: '/students', search: { tab: 'families', family: f.familyId } }))}
                />
              ))}
            </GroupedList>
            {!found.isPlaceholderData && found.hasNextPage && (
              <Button variant="secondary" size="lg" onClick={() => void found.fetchNextPage()} isLoading={found.isFetchingNextPage}>
                {k('more')}
              </Button>
            )}
          </>
        )
      ) : rows.length === 0 ? (
        <EmptyState size="card" title={k('none')} description={k('noneBody')} />
      ) : (
        <GroupedList header={k('header')} footer={families.data?.hasMore ? k('firstOnly', { value: formatNumber(count) }) : undefined}>
          {rows.map((f) => (
            <ListRow
              key={f.id}
              leading={<Avatar decorative name={f.primaryContact.name || f.name} size="md" className="ring-0" />}
              title={f.name}
              subtitle={
                <>
                  {f.primaryContact.name}
                  {f.primaryContact.name && ' · '}
                  <ContactPhone family={f} noPhone={k('noPhone')} />
                </>
              }
              {...push({ to: '/students', search: { tab: 'families', family: f.id } })}
            />
          ))}
        </GroupedList>
      )}
    </MobilePageFrame>
  )
}
