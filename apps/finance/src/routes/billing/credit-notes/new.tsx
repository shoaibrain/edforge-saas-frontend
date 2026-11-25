/** New credit note. Route: /finance/credit-notes/new (`studentId`, `studentName` pick the student). */
import { useSearch } from '@tanstack/react-router'
import type { NewCreditNoteSearch } from '../../../lib/finance'
import { CreditNoteFormPage } from '../../../components/billing/credit-notes/CreditNoteFormPage'

export default function NewCreditNotePage() {
  const search = useSearch({ strict: false }) as NewCreditNoteSearch
  return <CreditNoteFormPage search={search} />
}
