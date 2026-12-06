/**
 * Routes the screens project renders (S0-06, #805). UI tickets attach these
 * PNGs next to their design boards. Override per run with
 * SCREENS_ROUTES=/finance,/finance/payments.
 */

export const SCREEN_ROUTES = [
  '/home',
  '/academics',
  '/academics/students',
  '/academics/classrooms',
  '/academics/exams',
  '/finance',
  '/finance/payments',
  '/finance/invoices',
  '/finance/accounts',
  '/people',
  '/people/staff',
  '/settings/school',
  '/academics/setup/year',
  '/calendar',
]

export function screenRoutes(): string[] {
  const fromEnv = (process.env.SCREENS_ROUTES ?? '').split(',').map((r) => r.trim()).filter(Boolean)
  return fromEnv.length ? fromEnv : SCREEN_ROUTES
}

/** File-safe name for a route: `/finance/payments?tab=x` → `finance-payments-tab-x`. */
export function routeSlug(route: string): string {
  return route.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '') || 'root'
}
