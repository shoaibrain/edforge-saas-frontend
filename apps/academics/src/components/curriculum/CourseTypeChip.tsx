/**
 * CourseTypeChip — V2 course type badge
 *
 * Renders a colored chip based on normalized course type.
 * Replaces the old CourseTypeBadge that used Tailwind light-mode classes.
 */

import { formatCourseType, type CourseTypeStyle } from '../../utils/course-type'

const crayon = (hue: 'orange' | 'violet' | 'gold' | 'blue' | 'red') => ({
  bg: `rgb(var(--crayon-${hue}-soft))`,
  color: `rgb(var(--crayon-${hue}-ink))`,
})

const STYLE_MAP: Record<CourseTypeStyle, { bg: string; color: string }> = {
  standard: { bg: 'rgb(var(--background-tertiary))', color: 'rgb(var(--text-secondary))' },
  honors: crayon('gold'),
  ap: crayon('red'),
  dual: crayon('blue'),
  vocational: crayon('orange'),
  elective: crayon('violet'),
}

interface CourseTypeChipProps {
  type: string | null | undefined
}

export function CourseTypeChip({ type }: CourseTypeChipProps) {
  const { label, style } = formatCourseType(type)
  const colors = STYLE_MAP[style]

  return (
    <span
      // allow-presentation-style: per-course-type chip bg/text from the style map
      className="text-3xs font-medium py-0.5 px-2 rounded-md whitespace-nowrap"
      style={{ background: colors.bg, color: colors.color }}
    >
      {label}
    </span>
  )
}
