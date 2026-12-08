import { useState, type ImgHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../utils'
import { Monogram, initialsOf } from './Monogram'

const avatarVariants = cva(
  'inline-flex items-center justify-center overflow-hidden select-none ring-1 ring-[rgb(var(--border-primary))] transition-all duration-200',
  {
    variants: {
      size: {
        xs: 'w-6 h-6 text-xs',
        sm: 'w-8 h-8 text-sm',
        md: 'w-10 h-10 text-base',
        lg: 'w-12 h-12 text-lg',
        xl: 'w-16 h-16 text-xl',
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
  /** Display name: used for the initials fallback and alt text only. */
  name?: string
  /** Image source, e.g. `avatarUrl(kind, id)` from `@edforge/ui/avatar`. Without it, or on a load error, initials render. */
  src?: string
  /**
   * The person's name is already written beside the avatar (a row, a header):
   * the avatar is then silent, so the name is not read twice. Without it the
   * avatar is an image named for the person, with or without a photo.
   */
  decorative?: boolean
}

export function Avatar({
  name,
  src,
  size,
  shape,
  className,
  alt,
  decorative,
  ...props
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>()
  const hasError = !!src && failedSrc === src

  const silent = decorative || alt === '' || props['aria-hidden'] === true || props['aria-hidden'] === 'true'
  const label = alt || name || undefined
  const showImage = !!src && !hasError

  return (
    <div
      className={cn(
        avatarVariants({ size, shape }),
        'bg-[rgb(var(--background-tertiary))]',
        className
      )}
      {...(!showImage && (silent ? { 'aria-hidden': true } : label ? { role: 'img', 'aria-label': label } : {}))}
    >
      {showImage ? (
        <img
          src={src}
          alt={silent ? '' : alt || name || 'Avatar'}
          onError={() => setFailedSrc(src)}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
          {...props}
        />
      ) : (
        // The initials are drawn (Monogram); the wrapper carries the name (R1).
        <Monogram text={initialsOf(name) || '?'} className="font-semibold text-[rgb(var(--text-secondary))]" />
      )}
    </div>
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
            'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] font-semibold'
          )}
        >
          +{remainingCount}
        </div>
      )}
    </div>
  )
}

export { avatarVariants }

