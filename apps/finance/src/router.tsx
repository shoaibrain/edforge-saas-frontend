/**
 * Finance Router Configuration
 *
 * Defines the internal routing for the Finance micro-frontend.
 * Routes are flat (no /billing/ prefix) with legacy redirects for old paths.
 */

import {
    createRoute,
    createRootRoute,
    redirect,
    Outlet,
} from '@tanstack/react-router'
import { createRemoteRouter } from '@edforge/config/remote-router'
import { MfeNotFoundBoundary } from '@edforge/ui'
import { FinanceLayout } from './layouts/FinanceLayout'
import { Overview } from './routes/overview'
import { validateInvoicesSearch, validatePaymentsSearch } from './lib/finance/search'
import InvoicesPage from './routes/billing/invoices/index'
import InvoiceDetailPage from './routes/billing/invoices/$invoiceId'
import GenerateInvoicesPage from './routes/billing/invoices/generate'
import RepeatsPage from './routes/billing/invoices/repeats'
import PaymentsPage from './routes/billing/payments/index'
import RecordPaymentPage from './routes/billing/payments/record'
import FinanceReceiptPage from './routes/billing/payments/receipt'
import StudentAccountsPage from './routes/billing/accounts/index'
import StudentAccountPage from './routes/billing/accounts/$studentId'
import FeeStructuresPage from './routes/configuration/fee-structures'
import { EditFeePage, NewFeePage, PriceFeePage } from './routes/configuration/fee-structure-form'
import PaymentGatewaysPage from './routes/configuration/payment-gateways'
import DiscountRulesPage from './routes/configuration/discount-rules'
import { EditDiscountRulePage, NewDiscountRulePage } from './routes/configuration/discount-rule-form'
import { validateAccountsSearch, validateAgreementsSearch, validateCreditNotesSearch, validateDiscountRulesSearch, validateFeesSearch, validateNewCreditNoteSearch, validateOverviewSearch, validateRepeatsSearch } from './lib/finance'
import AgreementsListPage from './routes/billing/agreements/index'
import AgreementDetailPage from './routes/billing/agreements/$agreementId'
import ChangeTermsPage from './routes/billing/agreements/$agreementId.change'
import CreateAgreementPage, { type CreateAgreementSearch } from './routes/billing/agreements/create'
import CreditNotesPage from './routes/billing/credit-notes/index'
import NewCreditNotePage from './routes/billing/credit-notes/new'

// ============================================================================
// ROOT ROUTE
// ============================================================================

const rootRoute = createRootRoute({
    component: () => (
        <FinanceLayout>
            <Outlet />
        </FinanceLayout>
    ),
})

// ============================================================================
// ROUTES (flat — no /billing/ prefix)
// ============================================================================

// Overview (Index)
const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    validateSearch: validateOverviewSearch,
    component: Overview,
})

// Invoices List: the year by month. The URL holds the view (`validateInvoicesSearch`);
// `status`, `agreementChainId` and `agreementTitle` keep the links batch results
// and agreement pages already send.
const invoicesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/invoices',
    component: InvoicesPage,
    validateSearch: validateInvoicesSearch,
})

// Invoice Detail. `generated` is set by Generate invoices so the page opens
// with a banner saying whether the invoice was issued or kept as a draft.
const invoiceDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/invoices/$invoiceId',
    component: InvoiceDetailPage,
    validateSearch: (
        search: Record<string, unknown>,
    ): { generated?: 'issued' | 'draft' } => ({
        generated: search.generated === 'issued' || search.generated === 'draft' ? search.generated : undefined,
    }),
})

// Generate invoices: one student, or a batch (`mode=batch`). `studentId`
// opens One student on that student.
const generateInvoicesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/invoices/generate',
    component: GenerateInvoicesPage,
    validateSearch: (
        search: Record<string, unknown>,
    ): { mode?: 'batch'; studentId?: string; studentName?: string } => ({
        mode: search.mode === 'batch' ? 'batch' : undefined,
        studentId: typeof search.studentId === 'string' ? search.studentId : undefined,
        studentName: typeof search.studentName === 'string' ? search.studentName : undefined,
    }),
})

// Review repeats: each student and fee billed more than once in the year, and
// cancelling the unpaid copies. `year` is the academic year id, as on Invoices.
const repeatsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/invoices/repeats',
    component: RepeatsPage,
    validateSearch: validateRepeatsSearch,
})

// The old Bulk Generate page is now the Batch tab of Generate invoices.
const bulkGenerateRedirect = createRoute({
    getParentRoute: () => rootRoute,
    path: '/invoices/bulk-generate',
    beforeLoad: () => { throw redirect({ to: '/invoices/generate', search: { mode: 'batch' } }) },
})

// Payments List
const paymentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/payments',
    component: PaymentsPage,
    validateSearch: validatePaymentsSearch,
})

// Record Payment
const recordPaymentRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/payments/record',
    component: RecordPaymentPage,
    // `studentId` opens the page on that student's dues (from an invoice's
    // payment drawer); `invoiceId` + `amount` pay one known invoice.
    validateSearch: (
        search: Record<string, unknown>,
    ): { studentId?: string; studentName?: string; familyId?: string; invoiceId?: string; amount?: string } => ({
        studentId: typeof search.studentId === 'string' ? search.studentId : undefined,
        studentName: typeof search.studentName === 'string' ? search.studentName : undefined,
        familyId: typeof search.familyId === 'string' ? search.familyId : undefined,
        invoiceId: typeof search.invoiceId === 'string' ? search.invoiceId : undefined,
        amount:
            typeof search.amount === 'string' || typeof search.amount === 'number'
                ? String(search.amount)
                : undefined,
    }),
})

// Receipt Detail (M1.5-FU.2 — moved from shell). The optional `invoiceId`
// search param carries the originating invoice for the "Back to invoice"
// link; `recorded` is set by Record Payment so the page opens with a
// "Payment recorded" banner.
const receiptRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/payments/$paymentId/receipt',
    component: FinanceReceiptPage,
    validateSearch: (
        search: Record<string, unknown>,
    ): { invoiceId?: string; recorded?: boolean } => ({
        invoiceId: typeof search.invoiceId === 'string' ? search.invoiceId : undefined,
        recorded: search.recorded === true || search.recorded === 'true' ? true : undefined,
    }),
})

// Student Accounts
const accountsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/accounts',
    component: StudentAccountsPage,
    validateSearch: validateAccountsSearch,
})

// One student's account, keyed by the student: every page that links here
// knows the student, not all know the account id. `studentName` names a
// student who has no account at this school yet.
const accountDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/accounts/$studentId',
    component: StudentAccountPage,
    validateSearch: (
        search: Record<string, unknown>,
    ): { tab?: 'invoices'; studentName?: string } => ({
        tab: search.tab === 'invoices' ? 'invoices' : undefined,
        studentName: typeof search.studentName === 'string' ? search.studentName : undefined,
    }),
})

// Agreements List (FB-2.8)
const agreementsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/agreements',
    component: AgreementsListPage,
    validateSearch: validateAgreementsSearch,
})

// Create Agreement wizard (FB-2.9). MUST precede the $agreementId route so
// /agreements/create matches the wizard, not the detail param (same ordering
// trap as bulkGenerateRoute → invoiceDetailRoute).
const createAgreementRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/agreements/create',
    component: CreateAgreementPage,
    // "New agreement for these students" (cancelled and expired agreement pages) prefills the form.
    validateSearch: (search: Record<string, unknown>): CreateAgreementSearch => ({
        from: typeof search.from === 'string' && search.from ? search.from : undefined,
    }),
})

// Change terms (Wave 2, G5): version N+1 of an agreement.
const agreementChangeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/agreements/$agreementId/change',
    component: ChangeTermsPage,
})

// Agreement Detail (FB-2.8)
const agreementDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/agreements/$agreementId',
    component: AgreementDetailPage,
})

// Credit notes: scholarships, grants and fee waivers, and New credit note
const creditNotesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/credit-notes',
    component: CreditNotesPage,
    validateSearch: validateCreditNotesSearch,
})

const newCreditNoteRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/credit-notes/new',
    component: NewCreditNotePage,
    validateSearch: validateNewCreditNoteSearch,
})

// Configuration > Fee Structures
const feeStructuresRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/fee-structures',
    validateSearch: validateFeesSearch,
    component: FeeStructuresPage,
})

const newFeeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/fee-structures/new',
    component: NewFeePage,
})

const editFeeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/fee-structures/$feeId/edit',
    component: EditFeePage,
})

const priceFeeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/fee-structures/$feeId/price',
    component: PriceFeePage,
})

// Configuration > Discount rules: sibling discounts applied by invoice generation
const discountRulesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/discount-rules',
    validateSearch: validateDiscountRulesSearch,
    component: DiscountRulesPage,
})

const newDiscountRuleRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/discount-rules/new',
    component: NewDiscountRulePage,
})

const editDiscountRuleRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/discount-rules/$ruleId/edit',
    component: EditDiscountRulePage,
})

// Configuration > Payment Gateways
const paymentGatewaysRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/configuration/payment-gateways',
    component: PaymentGatewaysPage,
})

// ============================================================================
// LEGACY REDIRECTS
// ============================================================================

// /dashboard → / (merged into Overview)
const dashboardRedirect = createRoute({
    getParentRoute: () => rootRoute,
    path: '/dashboard',
    beforeLoad: () => { throw redirect({ to: '/' }) },
})

// /billing → /invoices (landing page removed, prefix flattened)
const billingRedirect = createRoute({
    getParentRoute: () => rootRoute,
    path: '/billing',
    beforeLoad: () => { throw redirect({ to: '/invoices' }) },
})

// /billing/invoices → /invoices
const billingInvoicesRedirect = createRoute({
    getParentRoute: () => rootRoute,
    path: '/billing/invoices',
    beforeLoad: () => { throw redirect({ to: '/invoices' }) },
})

// /billing/payments → /payments
const billingPaymentsRedirect = createRoute({
    getParentRoute: () => rootRoute,
    path: '/billing/payments',
    beforeLoad: () => { throw redirect({ to: '/payments' }) },
})

// /billing/accounts → /accounts
const billingAccountsRedirect = createRoute({
    getParentRoute: () => rootRoute,
    path: '/billing/accounts',
    beforeLoad: () => { throw redirect({ to: '/accounts' }) },
})

// ============================================================================
// ROUTE TREE
// ============================================================================

const routeTree = rootRoute.addChildren([
    indexRoute,
    // These must be before invoiceDetailRoute so they match before /$invoiceId.
    generateInvoicesRoute,
    bulkGenerateRedirect,
    repeatsRoute,
    invoicesRoute,
    invoiceDetailRoute,
    paymentsRoute,
    recordPaymentRoute,
    receiptRoute,
    accountsRoute,
    accountDetailRoute,
    createAgreementRoute,  // Must be before agreementDetailRoute so /agreements/create matches before /$agreementId
    agreementsRoute,
    agreementChangeRoute,
    agreementDetailRoute,
    creditNotesRoute,
    newCreditNoteRoute,
    feeStructuresRoute,
    newFeeRoute,
    editFeeRoute,
    priceFeeRoute,
    discountRulesRoute,
    newDiscountRuleRoute,
    editDiscountRuleRoute,
    paymentGatewaysRoute,
    // Legacy redirects
    dashboardRedirect,
    billingRedirect,
    billingInvoicesRedirect,
    billingPaymentsRedirect,
    billingAccountsRedirect,
])

export const router = createRemoteRouter({
    routeTree,
    basepath: '/finance', // IMPORTANT: Matches Shell mount point
    defaultNotFoundComponent: () => <MfeNotFoundBoundary mfe="finance" />, // M0.5 — was () => null which hid cross-MFE nav bugs
})

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router
    }
}
