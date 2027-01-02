/**
 * One Avatar for every person in EdForge (R-63, A-1 photo first).
 *
 * What it shows, in order (I-7): the person's own photo, else the school's
 * photo of them, else their initials on `background-tertiary`, about a third
 * of the circle high (40px circle, 14px letters, as the kit's `.ef-av`). Never
 * a drawn face: a generated `/avatar/v1/` picture passed as `src` shows the
 * initials instead. A photo loads lazily and fades in over `--duration-fast`
 * once it arrives (instantly under Reduce Motion) on top of the initials,
 * which hold its place until then; the initials and their ground leave after
 * the fade, so it never dips to an empty circle and a loaded photo stands
 * alone, as the frame draws it. Every real photo is masked from session replay
 * (`data-clarity-mask`, D-14).
 *
 * `official` is for school papers (ID cards, driver licenses, exam hall
 * sheets): the school photo, else the initials on the paper's own light
 * ground, the same in every theme because a paper isn't themed (kit photoOf).
 * Never a silhouette or a drawn face.
 */
import { useState, type ImgHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../utils'
import { PHOTO_PRIVACY_ATTRIBUTES, isGeneratedAvatar, type AvatarKind } from '../avatar'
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
  /** @deprecated Seeded the generated picture, which I-7 retired; kept so callers don't spread it onto the img. */
  personId?: string | null
  /** @deprecated As `personId`. */
  personKind?: AvatarKind
  /** A ready URL, as `personPicture()` builds it. Only a real photo shows; a generated `/avatar/v1/` one gives the initials. */
  src?: string
  /** On a school paper: the school photo, else the initials on the paper's own light ground. */
  official?: boolean
  /**
   * The person's name is already written beside the avatar (a row, a header):
   * the avatar is then silent, so the name is not read twice. Without it the
   * avatar is an image named for the person, with or without a photo.
   */
  decorative?: boolean
}

/** Takes what the photo covers away once the photo has faded in. */
const AFTER_FADE = 'transition-[background-color,visibility] delay-[var(--duration-fast)] duration-0 motion-reduce:delay-0'

function clean(url: string | null | undefined): string | undefined {
  const trimmed = typeof url === 'string' ? url.trim() : ''
  return trimmed || undefined
}

export function Avatar({
  name,
  photoUrl,
  schoolPhotoUrl,
  personId: _personId,
  personKind: _personKind,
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
  const photoShown = !!photo && loaded === photo

  const silent = decorative || alt === '' || imgProps['aria-hidden'] === true || imgProps['aria-hidden'] === 'true'
  const label = alt || name || undefined
  const initials = personInitialsOf(name) || '?'

  return (
    <span
      className={cn(avatarVariants({ size, shape }), official && 'sp-initials', className, photoShown && cn(AFTER_FADE, 'bg-transparent'))}
      data-avatar={photo ? 'photo' : 'initials'}
      {...(silent ? { 'aria-hidden': true } : label ? { role: 'img', 'aria-label': label } : {})}
    >
      <Monogram text={initials} className={cn('font-semibold', !official && 'text-[rgb(var(--text-secondary))]', photoShown && cn(AFTER_FADE, 'invisible'))} />
      {photo && (
        <img
          key={photo}
          {...imgProps}
          {...PHOTO_PRIVACY_ATTRIBUTES}
          src={photo}
          alt=""
          // A photo already in memory costs nothing to draw; left lazy, a row below the fold keeps its initials.
          loading={/^(data|blob):/.test(photo) ? 'eager' : 'lazy'}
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
