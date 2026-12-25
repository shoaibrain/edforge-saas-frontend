import { BookOpen, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Avatar, Button, ErrorState, Skeleton } from '@edforge/ui'
import { useBorrowerLoans, useLibrarySettings, useOwnAccount, useReturnBook, useStudentRecord } from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client'
import { dueDay, gradeName, holding, type Borrower } from './model'
import { Row } from './Row'

/** Who is at the desk, what they have out, and the two things to do about it. */
export function AtDesk({ schoolId, borrower, onIssue }: { schoolId: string; borrower: Borrower; onIssue: () => void }) {
  const student = useStudentRecord(schoolId, borrower.type === 'student' ? borrower.id : '')
  const staff = useOwnAccount(borrower.type === 'staff' ? borrower.id : '')
  const loans = useBorrowerLoans(schoolId, borrower.id)
  const settings = useLibrarySettings(schoolId)
  const takeBack = useReturnBook(schoolId)

  if ([loans, student, staff].some((r) => r.state === 'failed' || r.state === 'missing'))
    return <ErrorState title="Their books couldn't load" onRetry={() => void loans.refetch()} />
  const who = borrower.type === 'student' ? student.data : staff.data
  if (!who || !loans.data) return <Skeleton className="h-40 w-full rounded-xl" />

  const name = `${who.firstName} ${who.lastName}`
  const grade =
    student.data && 'currentGradeLevel' in student.data && student.data.currentGradeLevel
      ? gradeName(student.data.currentGradeLevel)
      : borrower.type === 'staff'
        ? 'Staff'
        : null
  const items = loans.data.items

  const back = (barcode: string, title: string) =>
    takeBack.mutate(
      { barcode },
      {
        onSuccess: ({ fine }) => void toast.success(fine ? `${title} is back. A late fine was recorded.` : `${title} is back`),
        onError: (error) => void toast.error(readApiError(error).message),
      },
    )

  return (
    <section>
      <h2 className="ef-display m-0 mb-2 px-1 text-lg font-semibold leading-6.5">At the desk</h2>
      <div data-surface="" className="rounded-2xl bg-[rgb(var(--background-secondary))] p-4 shadow-[var(--shadow-raised)]">
        <div className="mb-3 flex items-center gap-3">
          <Avatar name={name} size="md" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold leading-5.5 touch:text-phone-body">{name}</div>
            <div className="text-phone-footnote leading-4.5 text-text-secondary">
              {[grade, holding(items.length, settings.data?.maxOpenLoans)].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>
        {items.length > 0 && (
          <ul className="m-0 list-none overflow-hidden rounded-xl bg-[rgb(var(--background-primary))] p-0">
            {items.map((loan) => (
              <Row
                key={loan.loanId}
                lead={<BookOpen aria-hidden="true" className="size-4.5 shrink-0 text-text-secondary" />}
                title={loan.title}
                line={loan.daysOverdue ? `${loan.daysOverdue} ${loan.daysOverdue === 1 ? 'day' : 'days'} late` : `Due back ${dueDay(loan.dueOn)}`}
                action={
                  <Button variant="gray" size="sm" disabled={takeBack.isPending} onClick={() => back(loan.barcode, loan.title)}>
                    <Undo2 aria-hidden="true" />
                    Take back
                  </Button>
                }
              />
            ))}
          </ul>
        )}
        <Button variant="filled" className="mt-3" onClick={onIssue}>
          <BookOpen aria-hidden="true" />
          Issue a book
        </Button>
      </div>
    </section>
  )
}
