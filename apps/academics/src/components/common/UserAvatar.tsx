/** A person's initials in a coloured circle (#752 UI-06: one placeholder style everywhere). */

interface UserAvatarProps {
  userName: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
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

export function UserAvatar({ userName, size = 'md', className = '' }: UserAvatarProps) {
  const px = SIZES[size]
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
