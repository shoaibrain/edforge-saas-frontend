const HUES = ['teal', 'blue', 'violet', 'orange', 'gold', 'red'] as const

export interface CourseHue {
  /** Crayon for stripes, bars and borders. */
  mark: string
  /** Soft fill for tinted cells. */
  soft: string
  /** Ink for text on white or on the soft fill. */
  ink: string
}

/** Deterministic crayon for a course, keyed on its name. */
export function courseHue(name: string): CourseHue {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0
  }
  const hue = HUES[Math.abs(hash) % HUES.length]
  return {
    mark: `rgb(var(--crayon-${hue}))`,
    soft: `rgb(var(--crayon-${hue}-soft))`,
    ink: `rgb(var(--crayon-${hue}-ink))`,
  }
}
