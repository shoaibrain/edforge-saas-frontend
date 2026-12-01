import { vi } from 'vitest'

/** A router stand-in: `buildLocation` gives a readable href for each push. */
export const navigate = vi.fn()

export function routerMock() {
  return {
    useNavigate: () => navigate,
    useSearch: () => ({}),
    useRouter: () => ({
      buildLocation: (o: { to: string; params?: { studentId?: string }; search?: Record<string, string | undefined> }) => {
        const path = o.params?.studentId ? `/academics/students/${o.params.studentId}` : `/academics${o.to}`
        const q = new URLSearchParams(Object.entries(o.search ?? {}).filter((e): e is [string, string] => !!e[1])).toString()
        return { publicHref: q ? `${path}?${q}` : path }
      },
    }),
  }
}
