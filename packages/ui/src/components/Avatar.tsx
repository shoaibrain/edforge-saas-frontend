/**
 * One Avatar for every person in EdForge (R-63, A-1 photo first).
 *
 * What it shows, in order: the person's own photo, else the school's photo of
 * them, else today's generated picture (`avatarUrl`, seeded by their UUID),
 * else their initials on `background-tertiary`, about a third of the circle
 * high (40px circle, 14px letters, as the review's `.ef-av`). A photo loads
 * lazily and fades in over `--duration-fast` once it arrives (instantly under
 * Reduce Motion) on top of the generated picture or the initials, which hold
 * its place until then and stay beneath it, so the fade never dips to an
 * empty circle. Every real photo is masked from session replay
 * (`data-clarity-mask`, D-14).
 *
 * `official` is for school papers (ID and admit cards, exam hall sheets): the
 * real photo or an empty photo box, never a generated picture or initials.
 */
import { useState, type ImgHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../utils'
import { PHOTO_PRIVACY_ATTRIBUTES, avatarUrl, isGeneratedAvatar, type AvatarKind } from '../avatar'
import { Monogram, personInitialsOf } from './Monogram'

const avatarVariants = cva(
  'relative inline-flex flex-none items-center justify-center overflow-hidden select-none bg-[rgb(var(--background-tertiary))]',
  {
    variants: {
      size: {
        xs: 'w-6 h-6 text-3xs',
        // The frame's .ef-av sizes: sm 28/11, md 40/14, xl 64/22. `stack` is the frame's 32/11 face in a stack (.faces).
        sm: 'w-7 h-7 text-2xs',
        stack: 'w-8 h-8 text-2xs',
        md: 'w-10 h-10 text-sm',
        lg: 'w-12 h-12 text-base',
        xl: 'w-16 h-16 text-phone-title3',
        '2xl': 'w-20 h-20 text-2xl',
        '3xl': 'w-24 h-24 text-3xl',
      },
      shape: {
        circle: 'rounded-full',
        rounded: 'rounded-xl',
        square: 'rounded-lg',
      },
    },
    defaultVariants: {
      size: 'md',
      shape: 'circle',
    },
  }
)

export interface AvatarProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>,
  VariantProps<typeof avatarVariants> {
  /** Display name: the initials and the accessible name. Initials follow the name's script. */
  name?: string
  /** The person's own photo. */
  photoUrl?: string | null
  /** The school's photo of the person, used when they have none of their own. */
  schoolPhotoUrl?: string | null
  /** The person's UUID (studentId, staffId, userId): seeds the generated picture. */
  personId?: string | null
  /** Picks the generated style: adventurer for students, lorelei for staff and users. @default 'user' */
  personKind?: AvatarKind
  /**
   * A ready URL, as `personPicture()` builds it: a photo, or a generated
   * `/avatar/v1/` picture. Prefer `photoUrl` + `personId`.
   */
  src?: string
  /** On a school paper: the real photo or an empty photo box, nothing else. */
  official?: boolean
  /**
   * The person's name is already written beside the avatar (a row, a header):
   * the avatar is then silent, so the name is not read twice. Without it the
   * avatar is an image named for the person, with or without a photo.
   */
  decorative?: boolean
}

function clean(url: string | null | undefined): string | undefined {
  const trimmed = typeof url === 'string' ? url.trim() : ''
  return trimmed || undefined
}

export function Avatar({
  name,
  photoUrl,
  schoolPhotoUrl,
  personId,
  personKind = 'user',
  src,
  official = false,
  size,
  shape,
  className,
  alt,
  decorative,
  ...imgProps
}: AvatarProps) {
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set())
  const [loaded, setLoaded] = useState<string | undefined>()
  const fail = (url: string) => setFailed((prev) => new Set(prev).add(url))

  const given = clean(src)
  const photos = [clean(photoUrl), clean(schoolPhotoUrl), given && !isGeneratedAvatar(given) ? given : undefined]
  const photo = photos.find((url): url is string => !!url && !failed.has(url))
  const generatedCandidate = official ? undefined : (given && isGeneratedAvatar(given) ? given : avatarUrl(personKind, personId))
  const generated = generatedCandidate && !failed.has(generatedCandidate) ? generatedCandidate : undefined
  const photoShown = !!photo && loaded === photo

  const silent = decorative || alt === '' || imgProps['aria-hidden'] === true || imgProps['aria-hidden'] === 'true'
  const label = alt || name || undefined
  const initials = personInitialsOf(name) || '?'

  return (
    <span
      className={cn(avatarVariants({ size, shape }), className)}
      data-avatar={photo ? 'photo' : generated ? 'generated' : official ? 'empty' : 'initials'}
      {...(silent ? { 'aria-hidden': true } : label ? { role: 'img', 'aria-label': label } : {})}
    >
      {generated && (
        <img
          src={generated}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => fail(generated)}
          className="h-full w-full object-cover"
        />
      )}
      {!generated && !official && (
        <Monogram text={initials} className="font-semibold text-[rgb(var(--text-secondary))]" />
      )}
      {photo && (
        <img
          key={photo}
          {...imgProps}
          {...PHOTO_PRIVACY_ATTRIBUTES}
          src={photo}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(photo)}
          onError={() => fail(photo)}
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-opacity duration-[var(--duration-fast)] ease-[var(--ease-out)] motion-reduce:transition-none',
            photoShown ? 'opacity-100' : 'opacity-0',
          )}
        />
      )}
    </span>
  )
}

export interface AvatarGroupProps {
  children: React.ReactNode
  max?: number
  size?: VariantProps<typeof avatarVariants>['size']
}

export function AvatarGroup({
  children,
  max = 4,
  size = 'md',
}: AvatarGroupProps) {
  const childArray = Array.isArray(children) ? children : [children]
  const visibleAvatars = childArray.slice(0, max)
  const remainingCount = childArray.length - max

  return (
    <div className="flex -space-x-2">
      {visibleAvatars}
      {remainingCount > 0 && (
        <div
          className={cn(
            avatarVariants({ size, shape: 'circle' }),
            'text-[rgb(var(--text-secondary))] font-semibold'
          )}
        >
          +{remainingCount}
        </div>
      )}
    </div>
  )
}

export { avatarVariants }
