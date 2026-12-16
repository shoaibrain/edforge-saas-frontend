import type { ReactNode } from 'react'
import { Coins, Home, Phone } from 'lucide-react'
import { cn } from '../../utils'
import { Avatar } from '../Avatar'

export type HouseholdRole = 'main' | 'pays'

export interface HouseholdPerson {
  id: string
  name: string
  /** Photo URL; initials are drawn without one. */
  src?: string
  /** A short line under the name, e.g. "Mother" or "Class 5 A". */
  caption?: string
  /** Badges on the avatar: the main contact (phone) and who pays fees (coin). */
  roles?: readonly HouseholdRole[]
  /** The student this page is about: drawn with a ring. */
  current?: boolean
}

export interface HouseholdTreeProps {
  guardians: readonly HouseholdPerson[]
  children: readonly HouseholdPerson[]
  /** One plain sentence about the household, e.g. who to call and who pays. */
  summary: ReactNode
  /** Names the role badges for screen readers. */
  roleLabels: Record<HouseholdRole, string>
  /** Children past this many fold into "+N". The current student is always shown. */
  maxChildren?: number
  /** Label of the folded children, e.g. (n) => `${n} more`. */
  moreLabel?: (count: number) => string
  className?: string
}

const ROLE_ICON: Record<HouseholdRole, typeof Phone> = { main: Phone, pays: Coins }

/**
 * A household drawn as one tree: the guardians on top, joined through a house
 * to the children at the school. Roles ride on the avatars as badges and the
 * sentence says the rest, so there are no nested cards or repeated buttons.
 */
export function HouseholdTree({
  guardians,
  children,
  summary,
  roleLabels,
  maxChildren = 3,
  moreLabel = (n) => `+${n}`,
  className,
}: HouseholdTreeProps) {
  const current = children.filter((c) => c.current)
  const others = children.filter((c) => !c.current)
  const room = Math.max(0, maxChildren - current.length)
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
      <span className="line-clamp-2 w-full break-words text-sm font-medium leading-tight text-[rgb(var(--text-primary))]">{person.name}</span>
      {(person.caption || roles.length > 0) && (
        <span className="w-full truncate text-xs text-[rgb(var(--text-secondary))]">
          {person.caption}
          {roles.length > 0 && <span className="sr-only">{`, ${roles.map((r) => roleLabels[r]).join(', ')}`}</span>}
        </span>
      )}
    </li>
  )
}
