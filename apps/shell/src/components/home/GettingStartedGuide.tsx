/**
 * GettingStartedGuide — Linear-style onboarding checklist for new tenants.
 *
 * Shown at the top of the AdminCommandCenter when a tenant has just
 * completed onboarding. Each item links to the relevant setup page
 * and auto-completes when the action is detected.
 *
 * Phones (<640px): starts collapsed to a compact card — progress plus the
 * next step — so the attention pill and KPIs stay on the first screen. The
 * full checklist expands in place.
 */

import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useIsPhone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { motion, AnimatePresence } from 'framer-motion'
import {
  CheckCircle2,
  Circle,
  ChevronRight,
  ChevronDown,
  X,
  Sparkles,
  Lock,
} from 'lucide-react'
import type { GettingStartedItem } from '../../hooks/useGettingStarted'

// ============================================================================
// TYPES
// ============================================================================

interface GettingStartedGuideProps {
  items: GettingStartedItem[]
  completedCount: number
  totalCount: number
  onDismiss: () => void
}

// ============================================================================
// ANIMATION VARIANTS
// ============================================================================

const containerVariants = {
  hidden: { opacity: 0, y: -8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.3,
      staggerChildren: 0.05,
    },
  },
  exit: {
    opacity: 0,
    y: -12,
    height: 0,
    marginBottom: 0,
    transition: { duration: 0.25 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, x: -8 },
  visible: { opacity: 1, x: 0 },
}

// ============================================================================
// COMPONENT
// ============================================================================

export function GettingStartedGuide({
  items,
  completedCount,
  totalCount,
  onDismiss,
}: GettingStartedGuideProps) {
  const progress = totalCount > 0 ? completedCount / totalCount : 0
  const firstIncompleteIdx = items.findIndex((i) => !i.completed && !i.blocked)
  const { t } = useTranslation('dashboard')
  const isPhone = useIsPhone()
  const [expanded, setExpanded] = useState(false)
  const collapsed = isPhone && !expanded
  const nextItem = firstIncompleteIdx >= 0 ? items[firstIncompleteIdx] : undefined

  return (
    <AnimatePresence>
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="rounded-xl border overflow-hidden bg-[rgb(var(--background-secondary))] border-[rgb(var(--border-primary)/0.35)]"
      >
        {/* ── Header ──────────────────────────────────────────────────── */}
        <div
          className="flex items-center justify-between px-5 pt-4 pb-3 max-sm:px-4"
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex items-center justify-center rounded-lg bg-[rgb(var(--accent-enrollment)/0.12)]"
              style={{ width: 28, height: 28 }}
            >
              <Sparkles className="w-4 h-4 text-[#1D9E75]" />
            </div>
            <div>
              <h3 className="text-sm font-semibold leading-tight text-[rgb(var(--text-primary))]">
                Get started with EdForge
              </h3>
              <p className="text-xs mt-0.5 text-[rgb(var(--text-disabled))]">
                {completedCount} of {totalCount} complete
              </p>
            </div>
          </div>

          <button
            onClick={onDismiss}
            className="p-1.5 rounded-lg transition-colors hover:bg-[rgb(var(--background-overlay)/0.05)] dark:hover:bg-[rgb(var(--background-primary)/0.05)]"
            aria-label="Dismiss getting started guide"
          >
            <X className="w-4 h-4 text-[rgb(var(--text-disabled))]" />
          </button>
        </div>

        {/* ── Progress Bar ────────────────────────────────────────────── */}
        <div className="px-5 pb-3 max-sm:px-4">
          <div className="h-1.5 rounded-full overflow-hidden bg-[rgb(var(--background-tertiary)/0.5)]">
            <motion.div
              // allow-presentation-style: decorative brand progress gradient
              className="h-full rounded-full"
              style={{
                background: 'linear-gradient(90deg, #0a9396, #14b8a6)',
              }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: progress }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              layout
            />
          </div>
        </div>

        {/* ── Phone: compact next step + expand ───────────────────────── */}
        {isPhone && (
          <div className="flex flex-col gap-1 px-3 pb-3">
            {collapsed && nextItem && (
              <Link
                to={nextItem.href as any}
                data-getting-started-next=""
                className="flex min-h-11 items-center gap-3 rounded-lg px-2.5 py-2 no-underline bg-[rgb(var(--accent-enrollment)/0.12)]"
              >
                <Circle className="h-5 w-5 shrink-0 text-[#1D9E75]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                    {t('homeV2.gettingStarted.next')}
                  </span>
                  <span className="block truncate text-sm font-medium text-[rgb(var(--text-primary))]">
                    {nextItem.title}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-controls="getting-started-checklist"
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-[rgb(var(--text-secondary))] active:bg-[rgb(var(--background-tertiary)/0.6)]"
            >
              {expanded
                ? t('homeV2.gettingStarted.hideSteps')
                : t('homeV2.gettingStarted.showSteps', { count: totalCount })}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        )}

        {/* ── Checklist ───────────────────────────────────────────────── */}
        <div id="getting-started-checklist" hidden={collapsed} className="px-3 pb-3">
          {items.map((item, idx) => {
            const isFirstIncomplete = idx === firstIncompleteIdx
            const Icon = item.icon

            return (
              <motion.div key={item.id} variants={itemVariants}>
                <Link
                  to={item.blocked ? '/home' : (item.href as any)}
                  // allow-presentation-style: row highlight bg is hover/active-state driven (also set imperatively on mouse events)
                  className="group flex items-center gap-3 px-2.5 py-2.5 rounded-lg no-underline transition-colors"
                  style={{
                    background: isFirstIncomplete
                      ? 'rgb(var(--accent-enrollment) / 0.12)'
                      : 'transparent',
                    cursor: item.blocked ? 'default' : 'pointer',
                    opacity: item.blocked ? 0.5 : item.completed ? 0.6 : 1,
                  }}
                  onClick={(e) => {
                    if (item.blocked) e.preventDefault()
                  }}
                  onMouseEnter={(e) => {
                    if (!item.blocked && !isFirstIncomplete) {
                      e.currentTarget.style.background = 'rgb(var(--background-tertiary) / 0.6)'
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isFirstIncomplete) {
                      e.currentTarget.style.background = 'transparent'
                    }
                  }}
                >
                  {/* Status indicator */}
                  <div className="shrink-0">
                    {item.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-[#1D9E75]" />
                    ) : item.blocked ? (
                      <Lock className="w-4 h-4 ml-[1.5px] text-[rgb(var(--text-disabled))]" />
                    ) : (
                      <Circle className={`w-5 h-5 ${isFirstIncomplete ? 'text-[#1D9E75]' : 'text-[rgb(var(--text-disabled))]'}`} />
                    )}
                  </div>

                  {/* Icon */}
                  <div
                    className={`shrink-0 flex items-center justify-center rounded-md ${item.completed ? 'bg-[rgb(var(--accent-enrollment)/0.08)]' : 'bg-[rgb(var(--background-tertiary)/0.5)]'}`}
                    style={{ width: 28, height: 28 }}
                  >
                    <Icon className={`w-3.5 h-3.5 ${item.completed ? 'text-[#1D9E75]' : 'text-[rgb(var(--text-secondary))]'}`} />
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-medium leading-tight ${item.completed ? 'text-[rgb(var(--text-disabled))] line-through' : 'text-[rgb(var(--text-primary))]'}`}>
                        {item.title}
                      </span>
                      {isFirstIncomplete && (
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded-full bg-[#1D9E75] text-[#fff]">
                          Start here
                        </span>
                      )}
                    </div>
                    <span className="text-xs leading-tight mt-0.5 block text-[rgb(var(--text-disabled))]">
                      {item.blocked ? item.blockedHint : item.description}
                    </span>
                  </div>

                  {/* Arrow */}
                  {!item.completed && !item.blocked && (
                    <ChevronRight className="w-4 h-4 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity text-[rgb(var(--text-disabled))]" />
                  )}
                </Link>
              </motion.div>
            )
          })}
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
