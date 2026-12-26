/**
 * @edforge/finance-services
 *
 * Shared finance service layer: invoice/payment API services + React Query hooks.
 * Used by shell and finance MFE via Module Federation singleton.
 */

// Services
export {
  getInvoices,
  getInvoiceTotals,
  getInvoicesDue,
  getInvoice,
  getInvoiceProvenance,
  generateInvoice,
  updateInvoice,
  issueInvoice,
  cancelInvoice,
  cancelInvoicesOneByOne,
  adjustInvoiceCharge,
  getStudentAccounts,
  getStudentAccountSummary,
  getStudentLedger,
  bulkGenerateInvoices,
  bulkIssueInvoices,
  bulkCancelDrafts,
  issueInvoicesInChunks,
  ISSUE_CHUNK_SIZE,
  downloadInvoicePdf,
  getBulkPreview,
  getBulkPreviewByGrade,
  invoicesService,
  STATEMENT_PDF_MAX_LINES,
  StatementTooLongError,
} from './services/invoices.service'
export type {
  InvoiceListParams,
  InvoiceTotals,
  InvoicesDueResponse,
  InvoiceTotalsFigure,
  InvoiceTotalsParams,
  BulkGenerateInvoiceResponse,
  BulkSkippedStudent,
  BulkGenerateInvoiceDto,
  BulkGenerateOptions,
  BulkGenerateResult,
  BulkIssueInvoicesDto,
  BulkIssueInvoicesResponse,
  BulkCancelDraftsDto,
  BulkCancelDraftsResult,
  BulkPreviewParams,
  BulkPreviewResponse,
  GradePreview,
  GradePreviewRequest,
  IssueInChunksResult,
  CancelInvoicesResult,
} from './services/invoices.service'
export type {
  FinancePaginatedResponse,
  FinanceListQueryParams,
  StudentAccountListParams,
} from './types/pagination'
export type { SchoolPaymentListParams } from './services/payments.service'

export {
  initiatePayment,
  verifyPayment,
  getInvoicePayments,
  getSchoolPayments,
  getPayment,
  getPaymentReceipt,
  recordManualPayment,
  getFamilyOpenInvoices,
  getFamilySummary,
  voidPayment,
  setChequeClearance,
  createRefund,
  getDashboardSummary,
  getPaymentsSummary,
  parsePaymentsSummary,
  exportInvoicesCsv,
  exportPaymentsCsv,
  paymentsService,
} from './services/payments.service'
export type { PaymentsSummaryPeriod } from './services/payments.service'

// Family-billing (FB) — agreements service
export {
  getAgreements,
  getAgreement,
  getAgreementVersions,
  getStudentAgreements,
  getStudentAgreementSummary,
  createAgreement,
  activateAgreement,
  cancelAgreement,
  updateAgreement,
  agreementsService,
} from './services/agreements.service'
export type { AgreementListParams, AgreementListResponse } from './services/agreements.service'

// Credit notes (scholarships, grants, fee waivers)
export {
  getCreditNotes,
  getCreditNote,
  createCreditNote,
  applyCreditNote,
  cancelCreditNote,
} from './services/credit-notes.service'
export type { CreditNoteListParams } from './services/credit-notes.service'
export {
  creditNoteKeys,
  useCreditNotes,
  useCreditNote,
  useStudentCreditNotes,
  useSchoolCreditNotes,
  loadSchoolCreditNotes,
  useCreateCreditNote,
  useApplyCreditNote,
  useCancelCreditNote,
} from './hooks/useCreditNotes'
export type { CreditNoteFilters, SchoolCreditNotes, ApplyCreditNoteRequest } from './hooks/useCreditNotes'

// Discount rules (sibling discounts applied by invoice generation)
export {
  getDiscountRules,
  getDiscountRule,
  createDiscountRule,
  updateDiscountRule,
  deleteDiscountRule,
} from './services/discount-rules.service'
export type { DiscountRuleListParams } from './services/discount-rules.service'
export {
  discountRuleKeys,
  useDiscountRules,
  useDiscountRule,
  useCreateDiscountRule,
  useUpdateDiscountRule,
  useDeleteDiscountRule,
} from './hooks/useDiscountRules'

export {
  getFeeStructures,
  getFeeStructureVersions,
  getFeeStructureUsage,
  getFeeStructure,
  createFeeStructure,
  updateFeeStructure,
  deleteFeeStructure,
  feeStructuresService,
} from './services/fee-structures.service'
export type { FeeStructureUsage, FeeStructureUsageItem } from './services/fee-structures.service'

export {
  searchStudents,
  listAllStudents,
  getStudent,
  getStudentFamily,
  getGradeCounts,
} from './services/students.service'
export type { StudentSearchResult, StudentRecord, GradeCount } from './services/students.service'

// Pilot Onboarding Hardening PD.3.1 — opening-balance write
export { setOpeningBalance } from './services/student-accounts.service'

// Pilot Onboarding Hardening PD.3.2 — opening-balance mutation hook
export { useSetOpeningBalance } from './hooks/useSetOpeningBalance'

export {
  getAcademicYears,
  getCurrentAcademicYear,
} from './services/academic-years.service'
export type { AcademicYearOption } from './services/academic-years.service'

export {
  getEnabledGateways,
  getGatewayConfigs,
  saveGatewayConfig,
  paymentGatewaysService,
} from './services/payment-gateways.service'

// Hooks
export {
  feeStructureKeys,
  useFeeStructures,
  useFeeStructuresInfinite,
  useFeeStructureVersions,
  useFeeStructureUsage,
  useCreateFeeStructure,
  useUpdateFeeStructure,
  useDeleteFeeStructure,
} from './hooks/useFeeStructures'
export {
  bulkFeeAssignments,
  endFeeAssignment,
  getFeeAssignments,
  getStudentFeeAssignments,
} from './services/fee-assignments.service'
export type { FeeAssignmentListStatus } from './services/fee-assignments.service'
export {
  feeAssignmentKeys,
  useFeeAssignments,
  useStudentFeeAssignments,
  useBulkFeeAssignments,
  useEndFeeAssignment,
} from './hooks/useFeeAssignments'
export {
  getStudentBillableFees,
  previewInvoice,
  isUnsupportedRoute,
} from './services/billing-resolution.service'
export type {
  BillableFee,
  StudentBillableFees,
  InvoicePreview,
  InvoicePreviewLine,
  InvoicePreviewBlocker,
  InvoicePreviewNotice,
} from './services/billing-resolution.service'
export { useStudentBillableFees, useInvoicePreview } from './hooks/useBillingResolution'
export {
  useStudentPayables,
  useStudentsPayables,
  loadStudentPayables,
  PAYABLE_INVOICE_STATUSES,
  type StudentPayables,
  type BilledFee,
} from './hooks/useStudentPayables'
export {
  useStudentInvoiceHistory,
  loadStudentInvoiceHistory,
} from './hooks/useStudentInvoiceHistory'

export {
  paymentKeys,
  useInvoices,
  useInvoicesInfinite,
  useInvoice,
  useInvoiceProvenance,
  useGenerateInvoice,
  useIssueInvoice,
  useCancelInvoice,
  useCancelInvoices,
  useAdjustInvoiceCharge,
  useInvoicePayments,
  usePaymentsOfStudents,
  usePayerPayments,
  useInvoiceTotals,
  useInvoicesDue,
  useRereadInvoice,
  useFamilyOpenInvoices,
  useFamilySummary,
  useInitiatePayment,
  useVerifyPayment,
  isPaymentUnconfirmed,
  usePayment,
  usePaymentReceipt,
  useStudentAccounts,
  useStudentAccountSummary,
  useAccountStatement,
  useDownloadStatementPdf,
  useStudentAccountsInfinite,
  useStudentLedger,
  useStudentLedgerInfinite,
  useSchoolPayments,
  useSchoolPaymentsInfinite,
  useRecordManualPayment,
  useVoidPayment,
  useSetChequeClearance,
  useCreateRefund,
  useBulkGenerateInvoices,
  useBulkPreview,
  useBulkPreviewByGrade,
  useBulkIssueInvoices,
  useBulkCancelDrafts,
  useIssueInvoicesInChunks,
  useDashboardSummary,
  usePaymentsSummary,
  useExportInvoicesCsv,
  useExportPaymentsCsv,
  useDownloadReceiptPdf,
  useDownloadInvoicePdf,
  studentKeys,
  useSearchStudents,
  useStudent,
  useStudentFamily,
  useEnrolledStudents,
  useGradeCounts,
} from './hooks/usePayments'

// Family-billing (FB) — agreements hooks
export {
  agreementKeys,
  useAgreements,
  useSchoolAgreements,
  useAgreement,
  useAgreementVersions,
  useStudentAgreements,
  useStudentAgreementSummary,
  useCreateAgreement,
  useActivateAgreement,
  useCancelAgreement,
  useUpdateAgreement,
} from './hooks/useAgreements'

export {
  gatewayKeys,
  useEnabledGateways,
  useGatewayConfigs,
  useSaveGatewayConfig,
} from './hooks/usePaymentGateways'

export {
  academicYearKeys,
  useAcademicYears,
  useCurrentAcademicYear,
} from './hooks/useAcademicYears'

// M1.1 cross-MFE navigation helpers (viewDocument + receiptHref)
// retired in M1.5-FU.6 — the receipt page moved into Finance MFE so
// the cross-MFE shim has no consumers. Re-export removed; the
// helpers' source file is deleted.

// PDF error-toast helper (M1.11)
export { usePdfErrorToast, type PdfDocType } from './hooks/usePdfErrorToast'

// Bulk invoice-generate job poller (GET /finance/jobs/:jobId)
export { getInvoiceGenerateJob } from './services/async-bulk-jobs.service'
export type {
  AsyncBulkJobAck,
  AsyncBulkJobFailure,
  AsyncBulkJobResult,
  AsyncBulkJobStatus,
} from './types/async-jobs'

// Sprint F.5/F.6 — bulk-PDF-export (F.3 worker + F.4 controller).
// Frontend triggers via `useBulkInvoicePdfExport` then polls a single
// FinanceJob row via `useFinanceJob(jobId)` for the modal's progress
// bar. The polling URL is intentionally NOT school-scoped per the
// D.3 backend 404-not-403 enumerability contract.
export {
  bulkInvoicePdfExport,
  bulkReceiptPdfExport,
  getFinanceJob,
} from './services/bulk-pdf-export.service'
export { BULK_PDF_EXPORT_LIMITS } from './services/bulk-pdf-export.service'
export type {
  BulkInvoicePdfExportAck,
  BulkInvoicePdfExportDto,
  BulkPdfExportFormat,
  BulkReceiptPdfExportAck,
  BulkReceiptPdfExportDto,
  FinanceJobRow,
} from './services/bulk-pdf-export.service'
export { useFinanceJob } from './hooks/useFinanceJob'
export { useBulkInvoicePdfExport } from './hooks/useBulkInvoicePdfExport'
export { useBulkReceiptPdfExport } from './hooks/useBulkReceiptPdfExport'

// Pagination foundation (Sprint 0)
export { useFinancePaginatedQuery } from './hooks/useFinancePaginatedQuery'
export type {
  UseFinancePaginatedQueryOptions,
  UseFinancePaginatedQueryResult,
} from './hooks/useFinancePaginatedQuery'
export { normalizeFinanceListResponse } from './utils/normalize-finance-list-response'
export { flattenFinancePages } from './utils/flatten-finance-pages'
export { yearMoneyOf } from './utils/year-money'
export type { YearMoney } from './utils/year-money'
export { owedSummary, owedAges, owedAgeOfDays, agingItems, bucketDays, lateOf, lateForNeedsYou, pastNeedsYou, isLate, isNotDue, lateAgeOf, LATE_AGES, OWED_AGES, NEEDS_YOU_LATE_DAYS } from './utils/owed'
export type { LateAge, OwedAge, OwedAmount, OwedFigures, OwedItem, OwedSummary, OwedUnknown } from './utils/owed'
export { drainPages } from './utils/drain-pages'

// FIN-4.9 — ledger audit trail + display-name lookup
export {
  getLedgerAudit,
  auditShares,
  type LedgerAuditEntry,
  type LedgerAuditPage,
  type LedgerAuditQuery,
  type LedgerAuditShare,
  type LedgerAuditSubjectType,
} from './services/ledger-audit.service'
export {
  getFinanceAuditEvents,
  type FinanceAuditEvent,
  type FinanceAuditEventType,
  type FinanceAuditQuery,
} from './services/finance-audit.service'
export { useExportFinanceAudit, type FinanceAuditExport } from './hooks/useFinanceAudit'
export { getUserDisplayName } from './services/user-names.service'
export { useLedgerAudit, ledgerAuditKeys } from './hooks/useLedgerAudit'
export { useUserDisplayNames, useUserDisplayNamesState, isUserId, userNameKeys } from './hooks/useUserDisplayNames'
export { useStudentNames, studentNameKeys } from './hooks/useStudentNames'
export { useInvoiceNumbers } from './hooks/useInvoiceNumbers'

// Whole-list reads and school calendar data for the redesigned Finance pages
export { getFamilyMembers, getGradingPeriods, listFamilies, type GradingPeriod } from './services/school-calendar.service'
export { drainPages } from './utils/drain-pages'
export { financeYearKeys, useYearInvoices, useYearInvoicePages, YEAR_INVOICE_PAGE, useSchoolOpenInvoices, useSchoolStudentAccounts, useSchoolPaymentHistory, useGradingPeriods, useSchoolFamilies, useLoadSchoolFamilies, useFamiliesMembers } from './hooks/useFinanceYear'

export {
  closeDrawer,
  copyFeeYear,
  endAgreement,
  getAccountFamilies,
  getAgreementsSummary,
  getDrawerCloses,
  getFeeCleanup,
  getFeeDuplicates,
  getInvoicesForecast,
  getInvoicesUnbilled,
  previewAgreement,
} from './services/finance-views.service'
export type {
  AccountFamily,
  AgreementStandard,
  AgreementsSummary,
  CopyYearRequest,
  DrawerClose,
  FeeCleanup,
  FeeDuplicate,
  InvoicesForecastResponse,
  InvoicesUnbilledResponse,
} from './services/finance-views.service'
export {
  useAccountFamilies,
  useAgreementsSummary,
  useCloseDrawer,
  useCopyFeeYear,
  useDrawerCloses,
  useEndAgreement,
  useFeeCleanup,
  useFeeDuplicates,
  useInvoicesForecast,
  useInvoicesUnbilled,
  usePreviewAgreement,
} from './hooks/useFinanceViews'

export { getCollectionNotes, createCollectionNote } from './services/collection-notes.service'
export { useCollectionNotes, useCreateCollectionNote, collectionNoteKeys } from './hooks/useCollectionNotes'

export {
  familySendKeys,
  useFinanceSwitches,
  usePaperDelivery,
  useSendFeeReminders,
  useSendPapers,
  type AccountNote,
  type DeliveryState,
  type FinanceSwitches,
  type MoneyPaper,
  type PaperDelivery,
  type PaperResult,
  type PaperToSend,
  type Reach,
  type ReminderResult,
  type ReminderSaid,
  type RemindersSent,
} from './hooks/useFamilySends'

export { useLateBills } from './hooks/useLateBills'

export {
  refundRequestKeys,
  useApproveRefund,
  useAskForRefund,
  useDeclineRefund,
  useFinishRefund,
  useRefundRequest,
  useRefundRequests,
  useStartRefund,
  useWithdrawRefund,
  type RefundAsk,
  type RefundBill,
  type RefundRecord,
  type ReturnMethod,
} from './hooks/useRefundRequests'

export { creditNoteReasonKeys, useCreditNoteReasons, useNameCreditNoteReasons, type CreditNoteReasonCode, type CreditNoteReasons } from './hooks/useCreditNoteReasons'

export {
  billingToolKeys,
  decisionFor,
  paidBills,
  useBilledTwiceDecisions,
  useCounterMethods,
  useDecideBilledTwice,
  useDraftDuplicates,
  useOwedBySection,
  usePayBills,
  useSaveCounterMethods,
  type BilledPair,
  type BillShare,
  type CounterMethod,
  type CounterMethods,
  type DraftRun,
  type OwedBySection,
  type PayBillsRequest,
  type PayBillsStarted,
  type SectionsOwed,
} from './hooks/useBillingTools'

export {
  moneyRequestKeys,
  useAgreeToPlan,
  useApproveMoneyRequest,
  useAskForMoneyChange,
  useDeclineMoneyRequest,
  useMoneyApprovals,
  useMoneyRequest,
  useMoneyRequests,
  usePaymentPlans,
  usePlansToAgree,
  useWithdrawMoneyRequest,
  type MoneyApproval,
  type MoneyApprovals,
  type MoneyAsk,
  type MoneyRequestKind,
  type MoneyRequestRecord,
  type MoneyRequestStatus,
  type PaymentPlan,
} from './hooks/useMoneyRequests'

export { useContactReach } from './hooks/useContactReach'
export { useChildReach, type ChildReach } from './hooks/useChildReach'
export { useMoneyMutation } from './hooks/useMoneyMutation'
