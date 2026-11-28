/**
 * One school role on Roles & permissions: a coloured tile with the role's
 * name, one line on what it can do, who holds it, and a disclosure with what
 * it can do with each resource, grouped by area, in words.
 */

import type { AbacSchoolRole } from '@aibrains/shared-types'
import { useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  Eye,
  GraduationCap,
  HeartHandshake,
  Minus,
  School,
  ShieldCheck,
  Stethoscope,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@/lib/utils'
import type { AccessLevel, AreaAccess, ResourceAccess, RoleSummary } from '@/lib/role-matrix'
import { useMatrixNames } from './matrix-names'

export const goLink = 'whitespace-nowrap text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] no-underline hover:underline'

/** Each role's tile. The colour only marks the card; the role is always named beside it. */
const TILE = {
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  red: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
} as const

const ROLE_LOOK: Record<string, { tile: keyof typeof TILE; icon: LucideIcon }> = {
  Principal: { tile: 'violet', icon: School },
  VicePrincipal: { tile: 'blue', icon: ShieldCheck },
  Teacher: { tile: 'gold', icon: BookOpen },
  Accountant: { tile: 'orange', icon: Wallet },
  Counselor: { tile: 'blue', icon: HeartHandshake },
  Nurse: { tile: 'red', icon: Stethoscope },
  Staff: { tile: 'gold', icon: Briefcase },
  Student: { tile: 'violet', icon: GraduationCap },
  Parent: { tile: 'orange', icon: Users },
}
const FALLBACK_LOOK = { tile: 'blue', icon: UserRound } as const

const LEVEL_ICON: Record<AccessLevel, LucideIcon> = { change: Check, view: Eye, none: Minus }
const LEVEL_CLASS: Record<AccessLevel, string> = {
  change: 'font-semibold text-[rgb(var(--text-primary))]',
  view: 'font-medium text-[rgb(var(--text-secondary))]',
  none: 'text-[rgb(var(--text-tertiary))]',
}

/** "A, B and C" in the page's language. */
function useListJoin() {
  const { i18n } = useTranslation('settings')
  return (items: readonly string[]) => {
    try {
      return new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(items)
    } catch {
      return items.join(', ')
    }
  }
}

/**
 * Who holds each role, counted once for the page from the unfiltered
 * `GET /users` list read to its end; `holders` is null when it wasn't.
 */
export interface HeldCount {
  kind: 'loading' | 'counted' | 'capped' | 'unavailable'
  holders: Map<string, number> | null
}

export function HeldBy({ role, held }: { role: string; held: HeldCount | null }) {
  const { t } = useTranslation('settings')
  if (!held) return null
  if (held.kind === 'loading') return <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('rolesPage.heldCounting')}</span>
  const count = held.holders?.get(role) ?? 0
  return (
    <Link
      to="/settings/access"
      search={{ schoolRole: role as AbacSchoolRole }}
      className={goLink}
      title={held.holders ? undefined : t(held.kind === 'capped' ? 'rolesPage.heldCappedHint' : 'rolesPage.heldUnavailableHint')}
    >
      {held.holders ? (count === 0 ? t('rolesPage.heldNobody') : t('rolesPage.held', { count })) : t('rolesPage.heldNotCounted')}
      <span aria-hidden="true"> →</span>
    </Link>
  )
}

function SummaryLine({ summary }: { summary: RoleSummary }) {
  const { t } = useTranslation('settings')
  const names = useMatrixNames()
  const join = useListJoin()
  if (summary.kind !== 'some') return <>{t(`rolesPage.canDo.${summary.kind}`)}</>
  const change = join(summary.change.map(names.category))
  const view = join(summary.view.map(names.category))
  const key = summary.change.length && summary.view.length ? 'changeAndView' : summary.change.length ? 'change' : 'view'
  return <>{t(`rolesPage.canDo.${key}`, { change, view })}</>
}

function ResourceLine({ access }: { access: ResourceAccess }) {
  const { t } = useTranslation('settings')
  const names = useMatrixNames()
  const join = useListJoin()
  const Icon = LEVEL_ICON[access.level]
  const actions = (list: string[]) => join(list.map(names.action))
  return (
    <li className="flex flex-col gap-0.5 border-t border-[rgb(var(--border-secondary))] py-2 first:border-t-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="min-w-0 font-medium text-[rgb(var(--text-primary))]" title={access.description}>
          {names.resource(access.resource)}
        </span>
        <span className={cn('inline-flex items-center gap-1 text-sm', LEVEL_CLASS[access.level])}>
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t(`rolesPage.level.${access.level}`)}
        </span>
      </div>
      {access.level === 'change' && (
        <p className="m-0 text-xs text-[rgb(var(--text-secondary))]">
          {t('rolesPage.detail.can', { actions: actions(access.granted) })}
          {access.denied.length > 0 && (
            <span className="text-[rgb(var(--text-tertiary))]"> · {t('rolesPage.detail.cannot', { actions: actions(access.denied) })}</span>
          )}
        </p>
      )}
    </li>
  )
}

export function RoleCard({
  role,
  areas,
  summary,
  held,
}: {
  role: string
  areas: AreaAccess[]
  summary: RoleSummary
  held: HeldCount | null
}) {
  const { t } = useTranslation('settings')
  const names = useMatrixNames()
  const [open, setOpen] = useState(false)
  const id = useId()
  const headingId = `${id}-heading`
  const panelId = `${id}-panel`
  const look = ROLE_LOOK[role] ?? FALLBACK_LOOK
  const Icon = look.icon
  const name = t(`usersAccess.schoolRole.${role}`, { defaultValue: role })
  const about = t(`rolesPage.about.${role}`, { defaultValue: '' })

  return (
    <li className="list-none">
      <section
        aria-labelledby={headingId}
        className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] p-4.5"
      >
        <div className="flex items-start gap-3">
          <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', TILE[look.tile])} aria-hidden="true">
            <Icon className="h-5.5 w-5.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="m-0 text-lg font-semibold leading-6 text-[rgb(var(--text-primary))]">
              {name}
            </h2>
            {about && <p className="m-0 text-sm text-[rgb(var(--text-tertiary))]">{about}</p>}
          </div>
        </div>

        <p className="m-0 text-base text-[rgb(var(--text-primary))]">
          <SummaryLine summary={summary} />
        </p>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md text-sm font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] focus-visible:ring-offset-2"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} aria-hidden="true" />
            {t(open ? 'rolesPage.hideDetail' : 'rolesPage.showDetail', { role: name })}
          </button>
          <HeldBy role={role} held={held} />
        </div>

        <div id={panelId} role="region" aria-label={t('rolesPage.detailLabel', { role: name })} hidden={!open} className="flex flex-col gap-3">
          {areas.map((area) => (
            <div key={area.category} className="rounded-xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-primary))] px-3.5 py-2">
              <h3 className="m-0 pt-1 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{names.category(area.category)}</h3>
              <ul className="m-0 list-none p-0 text-sm">
                {area.resources.map((r) => (
                  <ResourceLine key={r.resource} access={r} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </li>
  )
}
