import type { LibraryLoanSummary } from '@aibrains/shared-types'
import { Avatar } from '@edforge/ui'
import { useOwnAccount, useStudentRecord } from '@edforge/api-client/hooks'
import { count } from './model'
import { Row } from './Row'

function LateRow({ schoolId, loan }: { schoolId: string; loan: LibraryLoanSummary }) {
  const student = useStudentRecord(schoolId, loan.borrowerType === 'student' ? loan.borrowerId : '')
  const staff = useOwnAccount(loan.borrowerType === 'staff' ? loan.borrowerId : '')
  const who = loan.borrowerType === 'student' ? student.data : staff.data
  const name = who ? `${who.firstName} ${who.lastName}` : loan.borrowerType === 'student' ? 'A student' : 'A staff member'
  return <Row lead={<Avatar name={name} size="md" />} title={name} line={`${loan.title} · ${count(loan.daysOverdue ?? 0, 'day')} late`} />
}

export function Late({ schoolId, loans }: { schoolId: string; loans: LibraryLoanSummary[] }) {
  return (
    <section>
      <h2 className="ef-display m-0 mb-2 px-1 text-lg font-semibold leading-6.5">Late</h2>
      <ul data-surface="" className="m-0 list-none overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))] p-0 shadow-[var(--shadow-raised)]">
        {loans.map((loan) => (
          <LateRow key={loan.loanId} schoolId={schoolId} loan={loan} />
        ))}
      </ul>
    </section>
  )
}
