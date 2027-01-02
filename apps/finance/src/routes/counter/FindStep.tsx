/**
 * Who is paying: a search, the families expected today and the ones who owe,
 * and on a wide screen the drawer being filled and what it has taken. A read
 * that fails says so; it never reads as "nobody owes".
 */
import { useMemo, useState } from 'react'
import { Search, Clock } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Skeleton, useIsPhone, OfflineBanner } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import {
  useCollectionNotes,
  useSearchStudents,
  useCurrentAcademicYear,
  useStudentAccountsInfinite,
} from '@edforge/finance-services'
import { useContactList } from '@edforge/api-client/hooks'
import type { StudentAccount } from '@edforge/types'
import { useCounterWords, useReadTime } from './words'
import { gradeAndSection } from './model'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import { Group, ReadFailed, Row, SectionHead } from './parts'
import { Drawer } from './Drawer'

const SHOWN = 6
/** Digits and the marks people write between them: a phone number, not a name. */
const DIALLED = /^\+?[\d\s().-]{4,}$/

export interface FindStepProps {
  schoolId: string
  today: string
  /** An accountant closes a drawer of their own. */
  ownsDrawer: boolean
  onPick: (studentId: string) => void
}

export function FindStep({ schoolId, today, ownsDrawer, onPick }: FindStepProps) {
  const { k, money } = useCounterWords()
  const { t } = useTranslation('payments')
  const phone = useIsPhone()
  const [query, setQuery] = useState('')
  const found = useSearchStudents(schoolId, query.trim())
  const year = useCurrentAcademicYear(schoolId)
  // The year is read first, so the list is asked for once, with its sections.
  const filters = { hasOutstandingBalance: true, enrollment: 'active', sort: 'daysLate', include: 'payerContact', classSectionYear: year.data?.yearId } as const
  const owing = useStudentAccountsInfinite(year.isLoading ? '' : schoolId, filters)
  const expected = useMemo(
    () => owing.items.filter((a) => a.promise?.state === 'pending' && a.promise.promisedDate.slice(0, 10) === today),
    [owing.items, today],
  )
  const searching = query.trim().length >= 2
  // A parent's number finds their children; the server matches phones for the roles that see them in full.
  const dialled = DIALLED.test(query.trim())
  const contacts = useContactList(schoolId, { search: query.trim() }, { canRead: dialled })
  const phoneMissed = dialled && contacts.state !== 'ready' && contacts.state !== 'loading'
  const matches = useMemo(() => {
    const byName = (found.data ?? []).map((s) => ({ studentId: s.studentId, name: s.fullName, grade: s.currentGradeLevel, parent: undefined as string | undefined }))
    if (!dialled) return byName
    const byPhone = contacts.rows.flatMap((c) =>
      c.studentAssociations.map((s) => ({ studentId: s.studentId, name: s.studentName, grade: s.gradeLevel, parent: [c.firstName, c.lastSurname].join(' ') })),
    )
    return [...new Map([...byName, ...byPhone].map((m) => [m.studentId, m])).values()]
  }, [dialled, found.data, contacts.rows])

  const account = (a: StudentAccount) => (
    <Row
      key={a.studentId}
      lead={<Avatar name={a.studentFullName ?? a.studentName} src={personPicture('student', a.studentId)} size="md" decorative />}
      title={a.studentFullName ?? a.studentName}
      sub={gradeAndSection(a.gradeLevel ? gradeLabelOf(a.gradeLevel, t) : undefined, a)}
      trailing={
        <>
          {money(a.balance)}
          {a.daysLate ? <Late days={a.daysLate} /> : null}
        </>
      }
      onPress={() => onPick(a.studentId)}
    />
  )

  const readTime = useReadTime()
  const expectedList = expected.length > 0 && (
    <>
      <SectionHead title={k('expected')} />
      <Group>{expected.map((a) => <ExpectedRow key={a.studentId} schoolId={schoolId} account={a} onPick={onPick} />)}</Group>
    </>
  )
  const list = (
    <div>
      <OfflineBanner since={owing.updatedAt ? readTime(owing.updatedAt) : undefined} />
      {year.isError && <ReadFailed message={k('sectionsFailed')} onRetry={year.refetch} />}
      {/* The drawn search is one filled box: the icon and the words together. */}
      <label className="ct-search">
        <Search aria-hidden="true" />
        <input
          // allow-native-form-control: the counter's drawn search, one filled box
          type="search"
          autoFocus={!phone}
          value={query}
          placeholder={k('searchPlaceholder')}
          aria-label={k('searchLabel')}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {searching ? (
        found.isError ? (
          <ReadFailed message={k('searchFailed')} onRetry={() => void found.refetch()} />
        ) : found.isLoading || (dialled && contacts.state === 'loading') ? (
          <Skeleton className="mt-4 h-30 w-full" />
        ) : (
          <>
            {phoneMissed && <ReadFailed message={k('phoneSearchFailed')} onRetry={contacts.refetch} />}
            {matches.length ? (
              <Group className="mt-4">
                {matches.map((m) => (
                  <Row
                    key={m.studentId}
                    lead={<Avatar name={m.name} src={personPicture('student', m.studentId)} size="md" decorative />}
                    title={m.name}
                    sub={[m.parent, m.grade ? gradeLabelOf(m.grade, t) : undefined].filter(Boolean).join(' · ') || undefined}
                    onPress={() => onPick(m.studentId)}
                  />
                ))}
              </Group>
            ) : phoneMissed ? null : (
              <>
                <div className="ct-none">
                  <span className="ct-none-icon">
                    <Search aria-hidden="true" />
                  </span>
                  <h2>{k('noMatch', { query: query.trim() })}</h2>
                  <p>{k('noMatchHelp')}</p>
                </div>
                {phone ? null : expectedList}
              </>
            )}
          </>
        )
      ) : owing.error ? (
        <ReadFailed message={k('owingFailed')} onRetry={() => void owing.refetch()} />
      ) : (year.isLoading || owing.isLoading) ? (
        <Skeleton className="mt-4 h-60 w-full" />
      ) : (
        <>
          {expectedList}
          <SectionHead title={k('owes')} />
          {owing.items.length === 0 ? (
            <p className="mx-1 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('nobodyOwes')}</p>
          ) : (
            <Group>{owing.items.slice(0, SHOWN).map((a) => account(a))}</Group>
          )}
        </>
      )}
    </div>
  )

  if (phone) return <div className="ct">{list}</div>
  return (
    <div className="ct ct-wide">
      {list}
      <div className="ct-side">
        <Drawer schoolId={schoolId} today={today} ownsDrawer={ownsDrawer} expected={owing.hasMore ? null : expected} />
      </div>
    </div>
  )
}

/** A family expected today: who is coming and what they said, as written on the account. */
function ExpectedRow({ schoolId, account: a, onPick }: { schoolId: string; account: StudentAccount; onPick: (studentId: string) => void }) {
  const { money } = useCounterWords()
  const { t } = useTranslation('payments')
  const notes = useCollectionNotes(schoolId, a.studentId)
  const words = notes.data?.find((n) => n.id === a.promise?.id)?.text
  const said = words ? words[0].toLocaleUpperCase() + words.slice(1) : undefined
  const sub = [a.payerContact?.name, said].filter(Boolean).join(' · ')
  return (
    <Row
      lead={<Avatar name={a.studentFullName ?? a.studentName} src={personPicture('student', a.studentId)} size="md" decorative />}
      title={a.studentFullName ?? a.studentName}
      sub={sub || gradeAndSection(a.gradeLevel ? gradeLabelOf(a.gradeLevel, t) : undefined, a)}
      trailing={money(a.balance)}
      onPress={() => onPick(a.studentId)}
    />
  )
}

function Late({ days }: { days: number }) {
  const { k } = useCounterWords()
  return (
    <span className="ct-badge-line">
      <span className={`ct-badge ${days > 30 ? 'ct-danger' : 'ct-warning'}`}>
        <Clock aria-hidden="true" />
        {k('daysLate', { count: days })}
      </span>
    </span>
  )
}
