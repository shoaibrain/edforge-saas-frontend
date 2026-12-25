/**
 * The library desk on the locked v2 design (place `library-desk`,
 * /academics/library): lend and take back books without leaving the counter.
 */
import { useRef, type ReactNode } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { BookOpen } from 'lucide-react'
import { useBooks, useOverdueLoans } from '@edforge/api-client/hooks'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { EmptyListShape, EmptyState, ErrorState, MobilePageFrame, NoAccess, Skeleton } from '@edforge/ui'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { v2Role } from '../../../config/nav-v2'
import { PageTitle } from '../PageTitle'
import { AtDesk } from './AtDesk'
import { Late } from './Late'
import { count, parseBorrower, type Borrower } from './model'
import { Scan } from './Scan'
import { roles } from './roles'

/** The place's title over whatever the desk has to show. */
function Framed({ line, children }: { line?: string; children: ReactNode }) {
  return (
    // The frame page already sets the margins: the phone frame's own are taken back.
    <div className="phone:-mx-4 phone:-mt-3">
      <MobilePageFrame chrome="root" title="Library">
        <div data-unit="academics-library-desk">
          <PageTitle title="Library" line={line} />
          {children}
        </div>
      </MobilePageFrame>
    </div>
  )
}

const Refused = () => (
  <Framed>
    <NoAccess title="The library desk is for the librarian" who="Students see the books they have on Today." />
  </Framed>
)

function Desk({ schoolId }: { schoolId: string }) {
  const books = useBooks(schoolId)
  const late = useOverdueLoans(schoolId)
  const navigate = useNavigate()
  const borrower = parseBorrower(useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get('borrower') }))
  const scanField = useRef<HTMLInputElement>(null)

  const empty = books.data?.items.length === 0
  const total = books.data?.items.reduce((n, t) => n + t.copiesTotal, 0)
  const lateLoans = late.data?.items ?? []

  const setBorrower = (b: Borrower) => void navigate({ to: '.', search: { borrower: `${b.type}:${b.id}` } as never, replace: true })

  if (books.state === 'refused') return <Refused />

  return (
    <Framed line={empty ? 'Catalog' : total !== undefined ? count(total, 'book') : undefined}>
      {books.state === 'failed' || books.state === 'missing' || books.state === 'off' ? (
        <ErrorState title="The catalog couldn't load" onRetry={() => void books.refetch()} />
      ) : !books.data ? (
        <>
          <Skeleton className="h-22 w-full rounded-xl" />
          <div className="mt-6 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-15 w-full rounded-xl" />
            ))}
          </div>
        </>
      ) : empty ? (
        <EmptyListShape columns={['Book', 'Accession no.', 'Shelf', 'On loan to']}>
          <EmptyState
            size="inline"
            icon={<BookOpen />}
            title="No books in the catalog yet"
            description="Import the library register from a spreadsheet; accession numbers are kept as they are."
          />
        </EmptyListShape>
      ) : (
        <>
          <Scan schoolId={schoolId} borrower={borrower} onBorrower={setBorrower} inputRef={scanField} />
          {lateLoans.length > 0 && (
            <p className="mb-4 mt-0 text-phone-subhead text-text-secondary">
              <b className="font-semibold text-text-primary">{lateLoans.length}</b> late
            </p>
          )}
          {late.state === 'failed' && <ErrorState title="Late books couldn't load" onRetry={() => void late.refetch()} />}
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
            {borrower && <AtDesk schoolId={schoolId} borrower={borrower} onIssue={() => scanField.current?.focus()} />}
            {lateLoans.length > 0 && <Late schoolId={schoolId} loans={lateLoans} />}
          </div>
        </>
      )}
    </Framed>
  )
}

export default function LibraryDeskV2() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const role = v2Role(user, schoolId)
  const { isOn, status: switches } = useFeatureSwitches()
  useFramePage()
  useDockPlace({ shape: 'record', kind: 'Library', back: { label: 'Academics', href: '/academics' } } as never)
  if (!schoolId || !role) return null
  if (!roles.includes(role) || (switches !== 'loading' && !isOn('acadLibrary'))) return <Refused />
  return <Desk schoolId={schoolId} />
}
