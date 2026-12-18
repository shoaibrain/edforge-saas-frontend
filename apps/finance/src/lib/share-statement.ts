/**
 * Share a student's statement as a PDF the way a phone shares a file, or
 * download it where the browser cannot share files (as receipts do).
 * A statement too long for one PDF is said in words by the caller.
 */
import { useMutation } from '@tanstack/react-query'
import { invoicesService, StatementTooLongError, usePdfErrorToast } from '@edforge/finance-services'
import { shareOrDownloadPdf } from './share-receipt'

export function statementFileName(studentName: string, to: string): string {
  const who = studentName.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'student'
  return `statement-${who}-${to}.pdf`
}

export function useShareStatement() {
  const showPdfError = usePdfErrorToast()
  return useMutation({
    mutationFn: async (vars: { schoolId: string; accountId: string; from: string; to: string; studentName: string; title: string }) => {
      const blob = await invoicesService.downloadStatementPdf(vars.schoolId, vars.accountId, { from: vars.from, to: vars.to })
      return shareOrDownloadPdf(blob, statementFileName(vars.studentName, vars.to), vars.title)
    },
    onError: (error) => {
      if (!(error instanceof StatementTooLongError)) showPdfError(error, 'statement')
    },
  })
}
