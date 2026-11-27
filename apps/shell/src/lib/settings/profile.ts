import { z } from 'zod'
import type { UserProfileFormValues } from '@/schemas/person.schema'
import { userAddressSchema } from '@/schemas/person.schema'
import type { UpdateUserDto, UserAddress, UserResponseDto } from '@/services/users.service'

/** Nepal's seven provinces, stored in `address.state` (D6, narrowed). */
export const PROVINCES = ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'] as const

export const COUNTRIES = ['US', 'CA', 'GB', 'AU', 'DE', 'FR', 'IN', 'JP', 'MX', 'BR', 'NP'] as const

const EMPTY_ADDRESS = { street: '', street2: '', city: '', state: '', postalCode: '', country: '' }

export function formValuesOf(profile: UserResponseDto | undefined): UserProfileFormValues {
  return {
    firstName: profile?.firstName ?? '',
    lastName: profile?.lastName ?? '',
    displayName: profile?.displayName ?? '',
    email: profile?.email ?? '',
    phone: profile?.phone ?? '',
    address: { ...EMPTY_ADDRESS, ...profile?.address },
  }
}

const ADDRESS_KEYS = ['street', 'street2', 'city', 'state', 'postalCode', 'country'] as const

/**
 * Only what changed. The address goes whole when any part of it changed, so
 * a server that replaces it keeps the parts this page does not show.
 */
export function profilePatch(before: UserProfileFormValues, after: UserProfileFormValues): UpdateUserDto {
  const patch: UpdateUserDto = {}
  if (after.firstName !== before.firstName) patch.firstName = after.firstName
  if (after.lastName !== before.lastName) patch.lastName = after.lastName
  if ((after.displayName ?? '') !== (before.displayName ?? '')) patch.displayName = after.displayName ?? ''
  if ((after.phone ?? '') !== (before.phone ?? '')) patch.phone = after.phone ?? ''
  const a = { ...EMPTY_ADDRESS, ...after.address }
  const b = { ...EMPTY_ADDRESS, ...before.address }
  if (ADDRESS_KEYS.some((key) => (a[key] ?? '') !== (b[key] ?? ''))) {
    patch.address = Object.fromEntries(ADDRESS_KEYS.map((key) => [key, a[key] ?? ''])) as unknown as UserAddress
  }
  return patch
}

export function displayNameOf(values: Pick<UserProfileFormValues, 'firstName' | 'lastName' | 'displayName' | 'email'>): string {
  return values.displayName?.trim() || `${values.firstName} ${values.lastName}`.trim() || values.email
}


type Translate = (key: string) => string

/** Letters in any script (सीता, Zoë, O'Brien), with marks, spaces, apostrophes, dots and hyphens. */
const NAME = /^[\p{L}\p{M}][\p{L}\p{M}\s'’.-]*$/u

/** The profile form, with its messages in the person's language. */
export function profileFormSchema(t: Translate) {
  const name = z
    .string()
    .trim()
    .min(1, t('account.page.nameRequired'))
    .max(50, t('account.page.nameTooLong'))
    .regex(NAME, t('account.page.nameInvalid'))
  return z.object({
    firstName: name,
    lastName: name,
    displayName: z.string().max(100, t('account.page.nameTooLong')).optional().or(z.literal('')),
    email: z.string(),
    phone: z.string().max(30).optional().or(z.literal('')),
    address: userAddressSchema.optional(),
  })
}
