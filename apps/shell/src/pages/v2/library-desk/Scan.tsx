import { useEffect, useRef, useState, type RefObject } from 'react'
import { ScanLine, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Input } from '@edforge/ui'
import { useBookCopy, useLendBook, useStudentList } from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client'
import { dueDay, type Borrower } from './model'

/**
 * The one field a card scanner, a book scanner and a typed name all go into.
 * A book on loan brings its borrower to the desk; a book on the shelf is lent
 * to whoever is there.
 */
export function Scan({
  schoolId,
  borrower,
  onBorrower,
  inputRef,
}: {
  schoolId: string
  borrower: Borrower | null
  onBorrower: (b: Borrower) => void
  inputRef: RefObject<HTMLInputElement | null>
}) {
  const [text, setText] = useState('')
  const [asked, setAsked] = useState('')
  const copy = useBookCopy(schoolId, asked)
  const students = useStudentList(schoolId, { search: asked, limit: 6 }, { canRead: !!asked })
  const lend = useLendBook(schoolId)
  const [matches, setMatches] = useState<{ id: string; name: string; number?: string }[]>([])

  const found = students.rows
  const settled = !!asked && copy.state !== 'loading' && students.state !== 'loading'

  // Runs once per question: the answers arrive, it acts, and the question is cleared.
  const answer = useRef(() => {})
  answer.current = () => {
    const done = () => {
      setAsked('')
      setText('')
    }
    if (copy.data) {
      const { copy: book, loan, title } = copy.data
      if (loan) onBorrower({ type: loan.borrowerType, id: loan.borrowerId })
      else if (book.status !== 'available') toast.error(`${title.title} is marked ${book.status}`)
      else if (!borrower) toast.error(`Scan the student's card first, then ${title.title}`)
      else
        lend.mutate(
          { barcode: book.barcode, borrowerType: borrower.type, borrowerId: borrower.id },
          {
            onSuccess: (l) => void toast.success(`${title.title} is due back ${dueDay(l.dueOn)}`),
            onError: (error) => void toast.error(readApiError(error).message),
          },
        )
      return done()
    }
    const exact = found.filter((s) => s.studentNumber?.toLowerCase() === asked.toLowerCase())
    const list = exact.length === 1 ? exact : found
    if (list.length === 1) onBorrower({ type: 'student', id: list[0].studentId })
    else if (list.length > 1) setMatches(list.map((s) => ({ id: s.studentId, name: s.fullName, number: s.studentNumber })))
    else toast.error(students.state === 'failed' ? "The search couldn't run. Try again." : `No book or student matches “${asked}”`)
    done()
  }

  useEffect(() => {
    if (settled) answer.current()
  }, [settled])

  return (
    <div data-surface="" className="mb-6 rounded-2xl bg-[rgb(var(--background-secondary))] p-5 shadow-[var(--shadow-raised)]">
      <div className="flex flex-wrap items-center gap-4">
        <ScanLine aria-hidden="true" className="size-6.5 shrink-0 text-text-secondary" strokeWidth={2} />
        <div className="min-w-50 flex-1">
          <div className="ef-display text-lg font-semibold leading-6.5">Scan a student card or a book</div>
          <div className="text-phone-footnote leading-4.5 text-text-secondary">Or type a name or accession number</div>
        </div>
        <form
          role="search"
          className="relative w-full sm:w-70"
          onSubmit={(e) => {
            e.preventDefault()
            setMatches([])
            setAsked(text.trim())
          }}
        >
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-secondary" />
          <Input
            ref={inputRef}
            className="border-transparent bg-[rgb(var(--background-tertiary))] pl-9"
            type="search"
            enterKeyHint="search"
            aria-label="Name or number"
            placeholder="Name or number"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </form>
      </div>
      {matches.length > 0 && (
        <ul aria-label="Matching students" className="m-0 mt-3 list-none p-0">
          {matches.map((m) => (
            <li key={m.id} className="border-t-[0.5px] border-[rgb(var(--separator))]">
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between gap-3 border-0 bg-transparent px-1 text-left text-phone-subhead text-text-primary"
                onClick={() => {
                  setMatches([])
                  onBorrower({ type: 'student', id: m.id })
                }}
              >
                <span>{m.name}</span>
                <span className="text-text-secondary">{m.number}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
