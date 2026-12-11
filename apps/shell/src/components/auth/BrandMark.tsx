import { useId } from 'react'

/** The EdForge mark in the brand gradient, for the logo row of signed-out pages. Decorative. */
export function BrandMark() {
  const gradientId = `si-brand-gradient-${useId().replace(/:/g, '')}`
  return (
    <svg className="si-brand-mark" viewBox="12 8 176 176" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="32" y1="158" x2="168" y2="34">
          <stop offset="0" stopColor="#245a6e" />
          <stop offset="1" stopColor="#45959a" />
        </linearGradient>
      </defs>
      <path
        d="M32 158 L85 52 Q94 34 112 34 L168 34 M100 96 L168 96 M100 158 L168 158"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="17"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
