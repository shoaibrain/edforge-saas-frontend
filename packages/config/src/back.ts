/**
 * Where a Back may go. The shell or the browser follows a Back, never a
 * module's own router, so it carries the whole address (`/academics/students`,
 * not `/students`, which is a "Page not found"). Only a page listed here
 * type-checks, and the route inventory test holds the list to real pages.
 */
import { navigateApp } from './school-context-channel'

export const BACK_PAGES = [
  '/academics',
  '/academics/classrooms',
  '/academics/classrooms/$sectionId',
  '/academics/curriculum',
  '/academics/curriculum/$courseId',
  '/academics/exams',
  '/academics/setup',
  '/academics/setup/classes',
  '/academics/setup/day',
  '/academics/setup/rooms',
  '/academics/setup/year',
  '/academics/students',
  '/academics/students/$studentId',
  '/finance',
  '/finance/accounts',
  '/finance/invoices',
  '/finance/payments',
  '/home',
  '/messages',
  '/people',
  '/people/attendance',
  '/people/residence/rooms',
  '/people/staff',
  '/people/staff/$staffId',
  '/people/transport',
  '/people/transport/buses',
  '/settings',
  '/settings/preferences',
] as const

type Filled<P extends string> = P extends `${infer Head}/$${string}/${infer Rest}`
  ? `${Head}/${string}/${Filled<Rest>}`
  : P extends `${infer Head}/$${string}`
    ? `${Head}/${string}`
    : P

type BackPage = Filled<(typeof BACK_PAGES)[number]>

/** A listed page, with a query or a part of the page if it needs one. */
export type AppPath = BackPage | `${BackPage}?${string}` | `${BackPage}#${string}`

/** A Back that leaves for another page. The dock, the phone's bar and a page's head all take it. */
export function backTo(label: string, href: AppPath) {
  return { label, href, onPress: () => navigateApp(href) }
}
