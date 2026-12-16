import type { ReactNode } from 'react'
import { Coins, Home, Phone, UserCheck } from 'lucide-react'
import { cn } from '../../utils'
import { Avatar } from '../Avatar'

export type HouseholdRole = 'main' | 'pays' | 'pickup'

export interface HouseholdPerson {
  id: string
  name: string
  /** Photo URL; initials are drawn without one. */
  src?: string
  /** A short line under the name, e.g. "Mother" or "Class 5 A". */
  caption?: string
  /** Badges on the avatar: the main contact (phone), who pays fees (coin), who can pick up (check). */
  roles?: readonly HouseholdRole[]
  /** The student this page is about: drawn with a ring. */
  current?: boolean
}

export interface HouseholdTreeProps {
  guardians: readonly HouseholdPerson[]
  /** The household's students at the school. */
  students: readonly HouseholdPerson[]
  /** People outside the household who may be called, e.g. an emergency contact: one small row under the tree. */
  contacts?: readonly HouseholdPerson[]
  /** Heading of the contacts row, e.g. "Other contacts". */
  contactsLabel?: string
  /** One plain sentence about the household, e.g. who to call and who pays. */
  summary: ReactNode
  /** Names the role badges for screen readers. */
  roleLabels: Record<HouseholdRole, string>
  /** Columns for students, the "+N" fold included, so names stay whole on a phone. The current student is always shown. */
  maxStudents?: number
  /** Label of the folded students, e.g. (n) => `${n} more`. */
  moreLabel?: (count: number) => string
  /** Shown instead of the tree when there is nobody to draw. */
  empty?: ReactNode
  className?: string
}

const ROLE_ICON: Record<HouseholdRole, typeof Phone> = { main: Phone, pays: Coins, pickup: UserCheck }

/**
 * A household drawn as one tree: the guardians on top, joined through a house
 * to the students at the school. Roles ride on the avatars as badges and the
 * sentence says the rest, so there are no nested cards or repeated buttons.
 */
export function HouseholdTree({
  guardians,
  students,
  contacts = [],
  contactsLabel,
  summary,
  roleLabels,
  maxStudents = 3,
  moreLabel = (n) => `+${n}`,
  empty,
  className,
}: HouseholdTreeProps) {
  if (guardians.length === 0 && students.length === 0 && contacts.length === 0 && empty) return <>{empty}</>
  const current = students.filter((c) => c.current)
  const others = students.filter((c) => !c.current)
  const fits = current.length + others.length <= maxStudents
  const room = fits ? others.length : Math.max(0, maxStudents - current.length - 1)
  const shown = [...current, ...others.slice(0, room)]
  const folded = others.length - Math.min(others.length, room)
  const kids: Array<HouseholdPerson | { id: '__more'; count: number }> = folded > 0 ? [...shown, { id: '__more', count: folded }] : shown

  const xs = (n: number) => Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * 100)
  const top = xs(guardians.length)
  const bottom = xs(kids.length)

  return (
    <figure
      className={cn(
        'relative overflow-hidden rounded-2xl p-4',
        'bg-[radial-gradient(ellipse_at_center,rgb(var(--tint)/0.10),transparent_70%)]',
        className,
      )}
    >
      {guardians.length > 0 && (
        <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${guardians.length}, minmax(0, 1fr))` }}>
          {guardians.map((g) => <Person key={g.id} person={g} roleLabels={roleLabels} />)}
        </ul>
      )}

      {guardians.length > 0 && kids.length > 0 && (
        <div className="relative h-16" aria-hidden="true">
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 64" preserveAspectRatio="none">
            {top.map((x) => (
              <path key={`g${x}`} d={`M ${x} 0 C ${x} 22, 50 10, 50 26`} fill="none" stroke="rgb(var(--tint) / 0.45)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            ))}
            {bottom.map((x) => (
              <path key={`c${x}`} d={`M 50 38 C 50 54, ${x} 42, ${x} 64`} fill="none" stroke="rgb(var(--tint) / 0.45)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <span className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-sm">
            <Home className="h-4 w-4" />
          </span>
        </div>
      )}

      {kids.length > 0 && (
        <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${kids.length}, minmax(0, 1fr))` }}>
          {kids.map((k) =>
            'count' in k ? (
              <li key={k.id} className="flex flex-col items-center gap-1 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[rgb(var(--background-tertiary))] text-sm font-semibold text-[rgb(var(--text-secondary))]">
                  +{k.count}
                </span>
                <span className="text-xs text-[rgb(var(--text-secondary))]">{moreLabel(k.count)}</span>
              </li>
            ) : (
              <Person key={k.id} person={k} roleLabels={roleLabels} />
            ),
          )}
        </ul>
      )}

      <figcaption className="mt-4 text-center text-sm text-[rgb(var(--text-secondary))]">{summary}</figcaption>

      {contacts.length > 0 && (
        <div className="mt-4 border-t border-[rgb(var(--border-primary))] pt-3">
          {contactsLabel && <p className="mb-2 text-xs font-medium text-[rgb(var(--text-tertiary))]">{contactsLabel}</p>}
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {contacts.map((c) => (
              <li key={c.id} className="flex min-w-0 items-center gap-2">
                <Avatar name={c.name} src={c.src} size="sm" decorative />
                <span className="min-w-0 text-sm leading-tight">
                  <span className="block break-words text-[rgb(var(--text-primary))]">{c.name}</span>
                  {(c.caption || c.roles?.length) && (
                    <span className="block text-xs text-[rgb(var(--text-secondary))]">
                      {[c.caption, ...(c.roles ?? []).map((r) => roleLabels[r])].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  )
}

function Person({ person, roleLabels }: { person: HouseholdPerson; roleLabels: Record<HouseholdRole, string> }) {
  const roles = person.roles ?? []
  return (
    <li className="flex min-w-0 flex-col items-center gap-1 text-center">
      <span className="relative">
        <Avatar
          name={person.name}
          src={person.src}
          size="lg"
          decorative
          className={cn(person.current && 'ring-2 ring-[rgb(var(--tint))] ring-offset-2 ring-offset-[rgb(var(--background-primary))]')}
        />
        {roles.length > 0 && (
          <span className="absolute -bottom-1 -right-1 flex gap-0.5">
            {roles.map((role) => {
              const Icon = ROLE_ICON[role]
              return (
                <span key={role} className="flex h-5 w-5 items-center justify-center rounded-full bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] ring-2 ring-[rgb(var(--background-primary))]">
                  <Icon className="h-3 w-3" aria-hidden="true" />
                </span>
              )
            })}
          </span>
        )}
      </span>
      <span className="w-full hyphens-auto break-words text-sm font-medium leading-tight text-[rgb(var(--text-primary))]">{person.name}</span>
      {(person.caption || roles.length > 0) && (
        <span className="w-full break-words text-xs leading-tight text-[rgb(var(--text-secondary))]">
          {person.caption}
          {roles.length > 0 && <span className="sr-only">{`, ${roles.map((r) => roleLabels[r]).join(', ')}`}</span>}
        </span>
      )}
    </li>
  )
}
