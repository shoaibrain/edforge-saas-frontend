import { z } from 'zod'
import type { UserProfileFormValues } from '@/schemas/person.schema'
import { userAddressSchema } from '@/schemas/person.schema'
import type { UpdateUserDto, UserAddress, UserResponseDto } from '@/services/users.service'

/** Nepal's seven provinces, stored in `address.state` (D6, narrowed). */
export const PROVINCES = ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'] as const

export const COUNTRIES = ['US', 'CA', 'GB', 'AU', 'DE', 'FR', 'IN', 'JP', 'MX', 'BR', 'NP'] as const

const EMPTY_ADDRESS = { street: '', street2: '', city: '', state: '', postalCode: '', country: '', province: '', district: '', municipality: '', wardNumber: '', landmark: '' }

/** The form's values; a Nepal school (`nepal`) starts Nepal's fields from what was saved before them. */
export function formValuesOf(profile: UserResponseDto | undefined, { nepal = false }: { nepal?: boolean } = {}): UserProfileFormValues {
  const address = { ...EMPTY_ADDRESS, ...profile?.address }
  return {
    firstName: profile?.firstName ?? '',
    lastName: profile?.lastName ?? '',
    displayName: profile?.displayName ?? '',
    email: profile?.email ?? '',
    phone: profile?.phone ?? '',
    address: nepal ? nepalFirst(address) : address,
  }
}

/**
 * An address saved before Nepal's fields existed kept the province in
 * `state` and the municipality in `city`: the form starts from those, so
 * nothing already entered is lost.
 */
function nepalFirst<A extends { state?: string; city?: string; province?: string; municipality?: string }>(a: A): A {
  return { ...a, province: a.province || a.state || '', municipality: a.municipality || a.city || '' }
}

/** Nepal's fields also go in the general ones, so a reader of `state` and `city` still finds them. */
export function withGeneralFields(values: UserProfileFormValues): UserProfileFormValues {
  const a = values.address
  if (!a) return values
  return { ...values, address: { ...a, state: a.province || a.state || '', city: a.municipality || a.city || '' } }
}

type AddressLike = Partial<Record<(typeof ADDRESS_KEYS)[number], string>>

/** An address holds anything at all. */
const hasAny = (a: AddressLike | undefined) => !!a && ADDRESS_KEYS.some((k) => (a[k] ?? '').trim() !== '')

/**
 * An address the server accepts is anchored by a street, or by a ward and a
 * municipality (#1628 R4B-6, edforge#498). An empty address needs neither.
 */
export function addressAnchored(a: AddressLike | undefined): boolean {
  if (!hasAny(a)) return true
  const has = (k: (typeof ADDRESS_KEYS)[number]) => (a?.[k] ?? '').trim() !== ''
  return has('street') || (has('wardNumber') && has('municipality'))
}

const ADDRESS_KEYS = ['street', 'street2', 'city', 'state', 'postalCode', 'country', 'province', 'district', 'municipality', 'wardNumber', 'landmark'] as const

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
    address: userAddressSchema
      .extend({ landmark: z.string().max(120, t('account.page.landmarkTooLong')).optional().or(z.literal('')) })
      .optional()
      .refine((a) => addressAnchored(a), { message: t('account.page.addressAnchor'), path: ['street'] }),
  })
}
