/**
 * The head of a record (record rule, design 2.0.1): who this is, then how to
 * reach them. Phone: centred, an 88px circle. iPad and desktop: the circle
 * (72px) beside the name. The record's job and More sit at the head's end on a
 * desktop only; on touch the dock carries them (DK-16).
 */
import type { ReactNode } from 'react'
import { cn } from '../../../utils'
import { recordFocus } from './RecordGroup'
import { Avatar } from '../../Avatar'
import type { AvatarKind } from '../../../avatar'

export interface RecordContact {
  label: string
  icon: ReactNode
  href?: string
  onPress?: () => void
  /** The one tile a family gets: its icon beside its words, as wide as they need. */
  wide?: boolean
}

export interface RecordPageHeadProps {
  name: string
  photoUrl?: string | null
  /** The record's id, for the generated picture when there is no photo. */
  personId?: string | null
  personKind?: AvatarKind
  /** The line under the name: "Grade 8 B · Homeroom teacher Claire Greene". */
  context?: ReactNode
  /** A status word under the context ("In today, 8:35 AM"). */
  status?: ReactNode
  /** A short line over the contact tiles ("Family: Sarah Carter, mother"). */
  line?: ReactNode
  contact?: readonly RecordContact[]
  /** Who the contact tiles reach, for the group's name ("Contact Sarah Carter"). */
  contactLabel?: string
  /** Desktop only: the quiet job, the filled job and RecordMore, in that order. */
  actions?: ReactNode
  className?: string
}

export function RecordPageHead({ name, photoUrl, personId, personKind = 'user', context, status, line, contact, contactLabel, actions, className }: RecordPageHeadProps) {
  return (
    <>
      <div className={cn('mb-6 mt-2 flex items-start gap-5 phone:mx-0 phone:mb-4 phone:mt-1 phone:flex-col phone:items-center phone:gap-2 phone:text-center', className)}>
        <Avatar
          name={name}
          photoUrl={photoUrl}
          personId={personId}
          personKind={personKind}
          decorative
          className="h-18 w-18 text-2xl phone:h-22 phone:w-22 phone:text-phone-title1"
        />
        <div className="min-w-0 flex-1 phone:flex-none">
          <h1 className="m-0 font-[family-name:var(--font-display)] text-3xl font-bold leading-9 tracking-[-0.02em] text-text-primary phone:text-phone-title1 phone:leading-8.5">
            {name}
          </h1>
          {context && <div className="mt-0.5 text-phone-subhead leading-5 text-text-primary">{context}</div>}
          {status && <div className="mt-2">{status}</div>}
          <div className="phone:hidden">
            <Reach line={line} contact={contact} contactLabel={contactLabel} />
          </div>
        </div>
        {actions && <div className="flex flex-none items-center gap-2 touch:hidden">{actions}</div>}
      </div>
      <div className="hidden phone:block">
        <Reach line={line} contact={contact} contactLabel={contactLabel} />
      </div>
    </>
  )
}

function Reach({ line, contact, contactLabel }: Pick<RecordPageHeadProps, 'line' | 'contact' | 'contactLabel'>) {
  return (
    <>
      {line && <p className="mb-2 mt-3 text-phone-footnote leading-4.5 text-text-secondary phone:mt-0 phone:text-center">{line}</p>}
      {contact && contact.length > 0 && (
        <div
          role="group"
          aria-label={contactLabel}
          className={cn('mb-0 flex gap-2 phone:mb-6 phone:justify-center', !line && 'mt-4')}
        >
          {contact.map((c) => (
            <ContactTile key={c.label} contact={c} />
          ))}
        </div>
      )}
    </>
  )
}

/** A link when `href` is set (tel:, sms:, mailto: open the system's own handler), else a button. */
function ContactTile({ contact }: { contact: RecordContact }) {
  const cls = cn(
    'flex min-h-14.5 min-w-19 flex-col items-center justify-center gap-1 rounded-xl border-0 bg-background-secondary px-3 py-2',
    'text-xs font-semibold leading-4 text-tint-ink no-underline [&_svg]:h-5 [&_svg]:w-5 phone:max-w-30 phone:flex-1',
    'transition-colors duration-150 hover:bg-[color-mix(in_srgb,rgb(var(--tint))_8%,rgb(var(--background-secondary)))]',
    recordFocus,
    contact.wide && 'min-h-11 flex-row gap-2 px-5 phone:max-w-none phone:flex-none',
  )
  if (contact.href !== undefined) {
    return (
      <a href={contact.href} onClick={contact.onPress} className={cls}>
        {contact.icon}
        {contact.label}
      </a>
    )
  }
  // Nothing to open yet: the tile stands as words, not as a button that does nothing.
  if (!contact.onPress) {
    return (
      <a aria-disabled="true" className={cn(cls, 'cursor-default')}>
        {contact.icon}
        {contact.label}
      </a>
    )
  }
  return (
    <button type="button" onClick={contact.onPress} className={cn(cls, 'font-sans')}>
      {contact.icon}
      {contact.label}
    </button>
  )
}
