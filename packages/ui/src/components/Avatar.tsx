import { useState, type ImgHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../utils'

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
}

export function Avatar({
  name,
  src,
  size,
  shape,
  className,
  alt,
  ...props
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>()
  const hasError = !!src && failedSrc === src

  // Get initials for fallback
  const initials = name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div
      className={cn(
        avatarVariants({ size, shape }),
        'bg-[rgb(var(--background-tertiary))]',
        className
      )}
    >
      {src && !hasError ? (
        <img
          src={src}
          alt={alt || name || 'Avatar'}
          onError={() => setFailedSrc(src)}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
          {...props}
        />
      ) : (
        // Initials are the person's picture, not a text label: drawn as CSS content so the
        // control's name (e.g. "Your account, …") is what its text says (WCAG 2.5.3, S14-02).
        <span aria-hidden="true" data-initials={initials || '?'} className="font-semibold text-[rgb(var(--text-secondary))] before:content-[attr(data-initials)]" />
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

