/**
 * BrandingColorPicker — RHF-integrated hex color input.
 *
 * Twin-control pattern (per the M3 plan): native `<input type="color">`
 * for visual picking + adjacent text input for clipboard paste / direct
 * hex entry. Both controls write to the same RHF field via Controller,
 * so the form-state is the single source of truth.
 *
 * **Why inline here (not promoted to @edforge/forms):** this is the
 * only consumer today. Promoting a primitive before knowing the second
 * consumer's needs is the over-abstraction trap the project memory
 * pins. M3-phase-2 (asset uploads) may add a FileField primitive at
 * that time; if/when a second branding-style color picker appears, we
 * promote then.
 *
 * **Normalization:** the picker emits `#RRGGBB` natively. The text
 * input accepts `#abc` shorthand → expand to `#aabbcc` on blur; rejects
 * non-hex characters on input. Server schema requires `#RRGGBB` (no
 * shorthand, no alpha) — we enforce client-side to fail fast before
 * the PATCH.
 */

import { useCallback, useId } from 'react'
import { useTranslation } from '@edforge/i18n'
import { cn } from '@edforge/ui'
// Use @edforge/forms re-exports to keep the dependency declaration honest:
// apps/shell doesn't declare react-hook-form directly — only @edforge/forms
// does. Importing through the package keeps the dependency graph traceable
// and matches BrandingForm.tsx's import style. (PR #89 review-fix.)
import { Controller, useFormContext } from '@edforge/forms'

interface BrandingColorPickerProps {
  /** RHF field name (e.g. `colorPalette.primary`). Supports dot notation. */
  name: string
  /** Visible label shown above the controls. */
  label: string
  /** Visible helper text shown beneath the controls. */
  helperText?: string
}

const HEX_FULL_PATTERN = /^#[0-9A-Fa-f]{6}$/
const HEX_SHORTHAND_PATTERN = /^#[0-9A-Fa-f]{3}$/

/**
 * Best-effort normalization on blur: accept `#abc` → `#aabbcc`, accept
 * `abc123` → `#abc123`, normalize hex letters to uppercase for the
 * stored value (the picker control itself emits lowercase; the
 * lowercase/uppercase distinction is cosmetic on the wire).
 */
function normalize(raw: string): string {
  let v = raw.trim()
  if (!v) return ''
  if (!v.startsWith('#')) v = `#${v}`
  if (HEX_SHORTHAND_PATTERN.test(v)) {
    // #abc → #aabbcc
    const r = v[1]
    const g = v[2]
    const b = v[3]
    v = `#${r}${r}${g}${g}${b}${b}`
  }
  if (HEX_FULL_PATTERN.test(v)) {
    return v.toUpperCase()
  }
  return raw // hand back original; RHF validation surfaces the error
}

/**
 * One-click swatches (owner walk): role tokens read from the theme, so no colour
 * is hard-coded. Each name is the colour a person sees, not the token's role.
 */
const SWATCH_TOKEN = {
  teal: 'tint',
  blue: 'area-finance-mark',
  green: 'state-success-mark',
  violet: 'area-academics-mark',
  gold: 'state-warning-mark',
  red: 'state-danger-mark',
} as const
const SWATCHES = Object.keys(SWATCH_TOKEN) as (keyof typeof SWATCH_TOKEN)[]
const SWATCH_BG: Record<keyof typeof SWATCH_TOKEN, string> = {
  teal: 'bg-[rgb(var(--tint))]',
  blue: 'bg-[rgb(var(--area-finance-mark))]',
  green: 'bg-[rgb(var(--state-success-mark))]',
  violet: 'bg-[rgb(var(--area-academics-mark))]',
  gold: 'bg-[rgb(var(--state-warning-mark))]',
  red: 'bg-[rgb(var(--state-danger-mark))]',
}

const lightSwatches = new Map<string, string | null>()

/** The `:root` (light theme) value of a CSS custom property, from the loaded stylesheets. */
function rootValue(prop: string): string {
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue // a cross-origin sheet can't be read
    }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule && rule.selectorText === ':root') {
        const v = rule.style.getPropertyValue(prop).trim()
        if (v) return v
      }
    }
  }
  return getComputedStyle(document.documentElement).getPropertyValue(prop).trim()
}

/**
 * `#RRGGBB` of a swatch's token as the light theme defines it, so the same
 * swatch saves the same colour whichever theme the admin uses (the colour goes
 * on printed receipts). Null when the theme isn't loaded. Read once per swatch.
 */
function swatchHex(name: keyof typeof SWATCH_TOKEN): string | null {
  if (typeof window === 'undefined') return null
  if (lightSwatches.has(name)) return lightSwatches.get(name)!
  const parts = rootValue(`--${SWATCH_TOKEN[name]}`).split(/[\s,]+/).map(Number)
  const hex =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? `#${parts.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
      : null
  if (hex) lightSwatches.set(name, hex)
  return hex
}

export function BrandingColorPicker({
  name,
  label,
  helperText,
}: BrandingColorPickerProps) {
  const { control } = useFormContext()
  const id = useId()
  const { t } = useTranslation('settings')

  const handlePickerChange = useCallback(
    (
      e: React.ChangeEvent<HTMLInputElement>,
      onChange: (value: string) => void,
    ) => {
      // Native color picker always emits a valid #rrggbb (lowercase).
      // Normalize to uppercase to match the text input's normalization.
      onChange(e.target.value.toUpperCase())
    },
    [],
  )

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const value: string = field.value ?? ''
        const safeForPicker = HEX_FULL_PATTERN.test(value) ? value : '#000000'

        return (
          <div className="space-y-1.5">
            <label htmlFor={id} className="block text-xs font-medium text-[rgb(var(--text-secondary))]">
              {label}
            </label>
            <div role="group" aria-label={t('brandingPage.swatches.label', { name: label })} className="flex flex-wrap items-center gap-1.5">
              {SWATCHES.map((swatch) => {
                const hex = swatchHex(swatch)
                const chosen = !!hex && hex === value.toUpperCase()
                return (
                  <button
                    key={swatch}
                    type="button"
                    disabled={field.disabled || !hex}
                    aria-pressed={chosen}
                    aria-label={t(`brandingPage.swatches.${swatch}`)}
                    title={t(`brandingPage.swatches.${swatch}`)}
                    onClick={() => hex && field.onChange(hex)}
                    className={cn(
                      'h-7 w-7 rounded-full border-2 disabled:opacity-40',
                      SWATCH_BG[swatch],
                      chosen ? 'border-[rgb(var(--text-primary))]' : 'border-[rgb(var(--background-primary))]',
                    )}
                  />
                )
              })}
            </div>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={safeForPicker}
                onChange={(e) => handlePickerChange(e, field.onChange)}
                onBlur={field.onBlur}
                className="w-12 h-10 rounded-md border border-[rgb(var(--border-primary))] cursor-pointer disabled:cursor-not-allowed bg-transparent"
                aria-label={label}
                disabled={field.disabled}
              />
              <input
                id={id}
                type="text"
                value={value}
                onChange={(e) => field.onChange(e.target.value)}
                onBlur={(e) => {
                  field.onChange(normalize(e.target.value))
                  field.onBlur()
                }}
                placeholder="#RRGGBB"
                maxLength={7}
                className="flex-1 max-w-40 px-3 py-2 text-sm font-mono rounded-md border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)] disabled:opacity-50"
                aria-invalid={!!fieldState.error}
                aria-describedby={
                  fieldState.error ? `${id}-error` : helperText ? `${id}-help` : undefined
                }
                disabled={field.disabled}
              />
            </div>
            {fieldState.error && (
              <p
                id={`${id}-error`}
                className="text-xs text-[rgb(var(--state-danger-fg))]"
                role="alert"
              >
                {fieldState.error.message ?? 'Invalid color'}
              </p>
            )}
            {!fieldState.error && helperText && (
              <p id={`${id}-help`} className="text-xs text-[rgb(var(--text-tertiary))]">
                {helperText}
              </p>
            )}
          </div>
        )
      }}
    />
  )
}
