import { useState } from 'react'
import { personPicture } from '@edforge/ui/avatar'

interface UserAvatarProps {
  userId?: string
  userName: string
  role?: 'student' | 'staff'
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  seed?: string
  photoUrl?: string | null
}

const SIZES = { sm: 24, md: 32, lg: 40, xl: 56 }

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  return (parts[0]?.[0] || '?').toUpperCase()
}

function getInitialsBgColor(name: string): string {
  const colors = [
    'bg-[rgb(var(--state-info-fg))]',
    'bg-[rgb(var(--state-success-fg))]',
    'bg-[rgb(var(--state-warning-fg))]',
    'bg-[rgb(var(--state-danger-fg))]',
    'bg-[rgb(var(--action-primary-bg))]',
    'bg-[rgb(var(--action-secondary-fg))]',
    'bg-[rgb(var(--state-info-fg))]',
    'bg-[rgb(var(--state-success-fg))]',
  ]
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

export function UserAvatar({ userId, userName, role = 'student', size = 'md', className = '', seed, photoUrl }: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const px = SIZES[size]
  const src = personPicture(role === 'staff' ? 'staff' : 'student', seed || userId, photoUrl)

  if (!src || failedUrl === src) {
    return (
      <div
        // allow-presentation-style: avatar font-size scales with the px size prop
        className={`inline-flex items-center justify-center rounded-full text-[rgb(var(--action-primary-fg))] font-medium flex-shrink-0 ${getInitialsBgColor(userName)} ${className}`}
        style={{ width: px, height: px, fontSize: px * 0.4 }}
        aria-label={userName}
      >
        {getInitials(userName)}
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={userName}
      className={`rounded-full flex-shrink-0 ${className}`}
      style={{ width: px, height: px }}
      loading="lazy"
      decoding="async"
      onError={() => setFailedUrl(src)}
    />
  )
}
