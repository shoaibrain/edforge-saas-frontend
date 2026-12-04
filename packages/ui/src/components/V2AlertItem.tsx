/**
 * V2AlertItem — Styled alert item for V2 pages
 *
 * Supports critical, warning, and info severities with
 * V2 token-based styling and optional CTA button.
 */

import type { ReactNode } from 'react'

const SEVERITY_CONFIG = {
  critical: {
    bg: 'rgb(var(--state-danger-bg))',
    border: 'rgb(var(--state-danger-border) / 0.45)',
    titleColor: 'rgb(var(--state-danger-fg))',
    countColor: 'rgb(var(--state-danger-fg))',
    iconBg: 'rgb(var(--state-danger-border) / 0.18)',
    iconColor: 'rgb(var(--state-danger-fg))',
    ctaBg: 'rgb(var(--background-secondary) / 0.7)',
    ctaBorder: 'rgb(var(--state-danger-border) / 0.6)',
    ctaColor: 'rgb(var(--state-danger-fg))',
  },
  warning: {
    bg: 'rgb(var(--state-warning-bg))',
    border: 'rgb(var(--state-warning-border) / 0.45)',
    titleColor: 'rgb(var(--state-warning-fg))',
    countColor: 'rgb(var(--state-warning-fg))',
    iconBg: 'rgb(var(--state-warning-border) / 0.18)',
    iconColor: 'rgb(var(--state-warning-fg))',
    ctaBg: 'rgb(var(--background-secondary) / 0.7)',
    ctaBorder: 'rgb(var(--state-warning-border) / 0.6)',
    ctaColor: 'rgb(var(--state-warning-fg))',
  },
  info: {
    bg: 'rgb(var(--state-info-bg))',
    border: 'rgb(var(--state-info-border) / 0.45)',
    titleColor: 'rgb(var(--state-info-fg))',
    countColor: 'rgb(var(--state-info-fg))',
    iconBg: 'rgb(var(--state-info-border) / 0.18)',
    iconColor: 'rgb(var(--state-info-fg))',
    ctaBg: 'rgb(var(--background-secondary) / 0.7)',
    ctaBorder: 'rgb(var(--state-info-border) / 0.6)',
    ctaColor: 'rgb(var(--state-info-fg))',
  },
}

export interface V2AlertItemProps {
  severity: 'critical' | 'warning' | 'info'
  title: string
  subtitle: string
  count?: number
  icon?: ReactNode
  cta?: { label: string; onClick: () => void }
}

export function V2AlertItem({
  severity,
  title,
  subtitle,
  count,
  icon,
  cta,
}: V2AlertItemProps) {
  const config = SEVERITY_CONFIG[severity]

  return (
    <div
      // allow-presentation-style: alert bg/border are severity-driven (config)
      className="flex items-center gap-3 rounded-[10px] border"
      style={{
        padding: '11px 14px',
        background: config.bg,
        borderColor: config.border,
      }}
      role="alert"
    >
      {/* Icon */}
      {icon && (
        <div
          // allow-presentation-style: icon chip background is severity-driven (config)
          className="flex items-center justify-center flex-shrink-0"
          style={{
            width: 28,
            height: 28,
            borderRadius: 7,
            background: config.iconBg,
          }}
        >
          <div
            // allow-presentation-style: icon fill is severity-driven (config)
            style={{ color: config.iconColor }}
            className="w-3.5 h-3.5 flex items-center justify-center"
          >
            {icon}
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p
          // allow-presentation-style: title color is severity-driven (config)
          className="text-xs font-medium truncate"
          style={{ color: config.titleColor }}
        >
          {title}
        </p>
        <p className="text-xs mt-0.5 truncate text-[rgb(var(--text-tertiary))]">
          {subtitle}
        </p>
      </div>

      {/* Count */}
      {count != null && (
        <span
          // allow-presentation-style: count color is severity-driven (config)
          className="text-sm font-semibold flex-shrink-0"
          style={{ color: config.countColor }}
        >
          {count}
        </span>
      )}

      {/* CTA button */}
      {cta && (
        <button
          onClick={cta.onClick}
          // allow-presentation-style: CTA colors are severity-driven (config)
          className="text-xs font-medium px-2.5 py-1 rounded-md border whitespace-nowrap flex-shrink-0 transition-opacity hover:opacity-80"
          style={{
            color: config.ctaColor,
            borderColor: config.ctaBorder,
            background: config.ctaBg,
          }}
        >
          {cta.label}
        </button>
      )}
    </div>
  )
}
