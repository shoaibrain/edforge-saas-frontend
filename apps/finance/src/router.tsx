/**
 * Finance Router Configuration
 *
 * Defines the internal routing for the Finance micro-frontend.
 * Routes are flat (no /billing/ prefix). Old paths are redirected by the
 * shell's legacy table before this router sees them (S2-03).
 */

import {
    createRoute,
    lazyRouteComponent,
    createRootRoute,
    Outlet,
    redirect,
} from '@tanstack/react-router'
import { createRemoteRouter } from '@edforge/config/remote-router'
import { LOADING_DELAY_MS, LoadingState, MfeNotFoundBoundary, RouteError } from '@edforge/ui'
import { FinanceLayout } from './layouts/FinanceLayout'
import { OverviewRoute } from './routes/overview-route'
import { validateBillsSearch, validateInvoicesSearch, validatePaymentsSearch, type AccountsSearch, type BillsSearch } from './lib/finance/search'
import { validateAccountsSearch, validateAgreementsSearch, validateCreditNotesSearch, validateDiscountRulesSearch, validateFeesSearch, validateNewCreditNoteSearch, validateOverviewSearch, validateRepeatsSearch } from './lib/finance'
import CreateAgreementPage, { type CreateAgreementSearch } from './routes/billing/agreements/create'

// One chunk per area (named below), not one for the whole module: a phone on a slow
// link fetches the area it opens. Finer than this, the extra chunks cost more than they save.
// The counter stands alone: it is opened all day and uses little of the payment pages.
const InvoicesPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-invoices" */ './routes/billing/invoices/index'))
const InvoiceDetailPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-invoices" */ './routes/billing/invoices/$invoiceId'))
const GenerateInvoicesPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-invoices" */ './routes/billing/invoices/generate'))
const RepeatsPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-invoices" */ './routes/billing/invoices/repeats'))
const PaymentsPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-payments" */ './routes/billing/payments/index'))
const CounterPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-counter" */ './routes/counter/CounterPage'))
const FinanceReceiptPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-payments" */ './routes/billing/payments/receipt'))
const StudentAccountsPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-payments" */ './routes/billing/accounts/index'))
const StudentAccountPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-payments" */ './routes/billing/accounts/$studentId'))
const FeeStructuresPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/fee-structures'))
const EditFeePage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/fee-structure-form'), 'EditFeePage')
const NewFeePage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/fee-structure-form'), 'NewFeePage')
const PriceFeePage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/fee-structure-form'), 'PriceFeePage')
const PaymentGatewaysPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/payment-gateways'))
const DiscountRulesPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/discount-rules'))
const EditDiscountRulePage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/discount-rule-form'), 'EditDiscountRulePage')
const NewDiscountRulePage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-setup" */ './routes/configuration/discount-rule-form'), 'NewDiscountRulePage')
const AgreementsListPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-agreements" */ './routes/billing/agreements/index'))
const AgreementDetailPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-agreements" */ './routes/billing/agreements/$agreementId'))
const ChangeTermsPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-agreements" */ './routes/billing/agreements/$agreementId.change'))
const CreditNotesPage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-invoices" */ './routes/billing/credit-notes/index'))
const NewCreditNotePage = lazyRouteComponent(() => import(/* webpackChunkName: "finance-invoices" */ './routes/billing/credit-notes/new'))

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
    component: OverviewRoute,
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
    ): { mode?: 'batch'; studentId?: string } => ({
        mode: search.mode === 'batch' ? 'batch' : undefined,
        studentId: typeof search.studentId === 'string' ? search.studentId : undefined,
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

// Payments List
const paymentsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/payments',
    component: PaymentsPage,
    validateSearch: validatePaymentsSearch,
})

// Take a payment, the counter. `studentId` opens on a student; `invoiceId` +
// `amount` pay one known bill.
const validateCounterSearch = (
    search: Record<string, unknown>,
): { studentId?: string; familyId?: string; invoiceId?: string; amount?: string } => ({
    studentId: typeof search.studentId === 'string' ? search.studentId : undefined,
    familyId: typeof search.familyId === 'string' ? search.familyId : undefined,
    invoiceId: typeof search.invoiceId === 'string' ? search.invoiceId : undefined,
    amount:
        typeof search.amount === 'string' || typeof search.amount === 'number'
            ? String(search.amount)
            : undefined,
})

const counterRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/counter',
    component: CounterPage,
    validateSearch: validateCounterSearch,
})

// The counter's old address.
const recordPaymentRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/payments/record',
    validateSearch: validateCounterSearch,
    beforeLoad: ({ search }) => {
        throw redirect({ to: '/counter', search, replace: true })
    },
})

// Receipt Detail (M1.5-FU.2 — moved from shell). The optional `invoiceId`
// search param carries the originating invoice for the "Back to invoice"
// link; `recorded` is set by Record Payment so the page opens with a
// "Payment recorded" banner.
// Collections: what is still out, how money came in, which classes are behind.
const collectionsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/reports/collections',
    component: lazyRouteComponent(() => import(/* webpackChunkName: "finance-reports" */ './routes/reports/collections')),
})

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
    validateSearch: (raw: Record<string, unknown>): AccountsSearch | BillsSearch => (raw.view === 'bills' ? validateBillsSearch(raw) : validateAccountsSearch(raw)),
})

// One student's account, keyed by the student: every page that links here
// knows the student, not all know the account id. A name carried in history
// state names a student who has no account at this school yet.
const accountDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/accounts/$studentId',
    component: StudentAccountPage,
    validateSearch: (
        search: Record<string, unknown>,
    ): { tab?: 'invoices' } => ({
        tab: search.tab === 'invoices' ? 'invoices' : undefined,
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

// Old finance URLs (/billing/…, /dashboard, /invoices/bulk-generate) are
// answered by the shell's legacy table (apps/shell/src/router/legacy-redirects.ts, S2-03).

// ============================================================================
// ROUTE TREE
// ============================================================================

const routeTree = rootRoute.addChildren([
    indexRoute,
    // These must be before invoiceDetailRoute so they match before /$invoiceId.
    generateInvoicesRoute,
    repeatsRoute,
    invoicesRoute,
    invoiceDetailRoute,
    paymentsRoute,
    counterRoute,
    recordPaymentRoute,
    receiptRoute,
    collectionsRoute,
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
])

export const router = createRemoteRouter({
    routeTree,
    basepath: '/finance', // IMPORTANT: Matches Shell mount point
    defaultNotFoundComponent: () => <MfeNotFoundBoundary mfe="finance" />, // M0.5 — was () => null which hid cross-MFE nav bugs
    defaultErrorComponent: RouteError,
    defaultPendingMs: LOADING_DELAY_MS,
    defaultPendingComponent: () => <LoadingState delayMs={0} className="px-4 py-6 sm:px-6" />,
})

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router
    }
}
