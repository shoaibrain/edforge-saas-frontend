/**
 * Placeholder notice for the D1–D4 async bulk-job actions.
 *
 * The frontend shipped four bulk drawers (send receipts, send reminders,
 * send statements, adjust balance) whose backends were never built. Each
 * one POSTs to a path that exists in neither the finance service nor
 * `server/lib/tenant-api-prod.json`:
 *
 *   POST /finance/schools/:schoolId/payments/bulk-send-receipt
 *   POST /finance/schools/:schoolId/invoices/bulk-send-reminder
 *   POST /finance/schools/:schoolId/student-accounts/bulk-send-statement
 *   POST /finance/schools/:schoolId/student-accounts/bulk-adjust
 *
 * A route missing from the API-B spec falls through to API Gateway's IAM
 * auth default, so the operator sees `403 Missing Authentication Token` —
 * an auth failure for a feature that was never shipped.
 *
 * Until each backend lands these actions announce themselves instead of
 * firing a request. To re-enable one, delete its guard at the call site
 * (the `onAction` handler) and restore the drawer — not this helper,
 * which stays until all four are live.
 */

import { toast } from 'sonner'

export function notifyComingSoon(title: string, body: string): void {
  toast.info(title, { description: body })
}
