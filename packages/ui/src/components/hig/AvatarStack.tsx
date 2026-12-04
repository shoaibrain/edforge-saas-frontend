/**
 * AvatarStack — overlapping faces with a "+N" (#717 spec §10.5): the class on
 * a Today card, staff away, families to follow up. Faces are the school's
 * photo or initials (P9); never a third-party avatar service. In phone portrait
 * faces overlap by 4px, so initials are never clipped (#756 §6.3, A-5);
 * landscape keeps the old overlap (§6.8).
 */
import { cn } from '../../utils'
import { Avatar } from '../Avatar'
import { CRAYON_SURFACE, type CrayonHue } from './tones'

export interface AvatarStackPerson {
  name: string
  /** The school's photo, when it uploaded one. Initials otherwise. */
  src?: string
}

export interface AvatarStackProps {
  people: readonly AvatarStackPerson[]
  /** Faces shown before "+N". @default 4 */
  max?: number
  /** Total behind the list when `people` is a sample (41 students, 4 shown). */
  total?: number
  /** @default 'sm' (32px). `md` is 40px. */
  size?: 'sm' | 'md'
  /** The surface the stack sits on, for the separating ring: a card, a Today card, or the page itself. @default 'surface' */
  on?: 'surface' | 'today' | 'page'
  /**
   * Crayon faces in this order, for the initials of people without a photo
   * (the classroom header, board D7). Without it, faces are neutral.
   */
  tones?: readonly CrayonHue[]
  /** Accessible name, e.g. "41 students". The faces themselves are decorative. */
  label: string
  className?: string
}

// Portrait overlap is 4px (#756 A-5); landscape keeps the pre-#756 overlap.
const OVERLAP = {
  sm: '-ms-2.5 phone-portrait:-ms-1',
  md: '-ms-3 phone-portrait:-ms-1',
} as const

const RING = {
  surface: 'ring-2 ring-[rgb(var(--background-secondary))]',
  today: 'ring-2 ring-[rgb(var(--today-to))]',
  page: 'ring-2 ring-[rgb(var(--background-primary))]',
}

const FACE = { sm: 'h-8 w-8', md: 'h-10 w-10' } as const

function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function AvatarStack({ people, max = 4, total, size = 'sm', on = 'surface', tones, label, className }: AvatarStackProps) {
  const shown = people.slice(0, max)
  const rest = (total ?? people.length) - shown.length
  return (
    <span role="img" aria-label={label} className={cn('flex items-center', className)}>
      {shown.map((person, i) => {
        const tone = tones?.length && !person.src ? tones[i % tones.length] : undefined
        return tone ? (
          <span
            key={`${person.name}-${i}`}
            aria-hidden="true"
            className={cn('inline-grid flex-none place-items-center rounded-full', FACE[size], CRAYON_SURFACE[tone], RING[on], i > 0 && OVERLAP[size])}
          >
            <span className="text-2xs font-bold">{initialsOf(person.name) || '?'}</span>
          </span>
        ) : (
          <Avatar
            key={`${person.name}-${i}`}
            name={person.name}
            src={person.src}
            alt=""
            size={size}
            className={cn(RING[on], i > 0 && OVERLAP[size], 'text-xs')}
          />
        )
      })}
      {rest > 0 && (
        <span
          aria-hidden="true"
          className={cn(
            'inline-grid place-items-center rounded-full text-xs font-semibold',
            FACE[size],
            OVERLAP[size],
            RING[on],
            on === 'today'
              ? 'bg-[rgb(var(--today-ink)/0.18)] text-[rgb(var(--today-ink))]'
              : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
          )}
        >
          {tones?.length ? <span className="text-2xs font-bold">+{rest}</span> : `+${rest}`}
        </span>
      )}
    </span>
  )
}
