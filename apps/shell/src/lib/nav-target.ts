/** A nav item's href as the router takes it: a view in the query (`/settings?view=x`) goes in `search`. */
export function navTarget(href: string): { to: string; search?: Record<string, string> } {
  const [to, query] = href.split('?')
  return query ? { to: to!, search: Object.fromEntries(new URLSearchParams(query)) } : { to: to! }
}
