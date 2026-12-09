/**
 * The school's document branding as form values (Sprint M3; School profile,
 * C-04/C-12): the schema that mirrors the server's `schoolBrandingSchema`,
 * the values from a stored branding, and the partial PATCH of what changed.
 * The server treats `PATCH /schools/:id/branding` as a merge, so only
 * changed fields are sent; an omitted field is left alone.
 */
import { z } from 'zod'
import type { SchoolBrandingDto, UpdateBrandingRequest } from '@edforge/identity-services'

type Translate = (key: string) => string

// S3 key fields (phase 2): the form holds the staged key (string) per
// asset slot. Empty string means "no staged change for this slot."
// The diff helper compares against initialBranding to decide whether
// to include the key in the PATCH body.
const s3KeyOrEmpty = z.string().max(500).or(z.literal(''))

export function makeBrandingFormSchema(t: Translate) {
  const hexOrEmpty = z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, t('brandingPage.validation.hex'))
    .or(z.literal(''))
  return z
  .object({
    formalName: z.string().max(200).or(z.literal('')),
    tagline: z.string().max(100).or(z.literal('')),
    panNumber: z.string().max(32).or(z.literal('')),
    vatNumber: z.string().max(32).or(z.literal('')),
    phone: z.string().max(50).or(z.literal('')),
    email: z.string().email(t('brandingPage.validation.email')).or(z.literal('')),
    addressLinesText: z.string(),
    primaryColor: hexOrEmpty,
    accentColor: hexOrEmpty,
    logoS3Key: s3KeyOrEmpty,
    principalSignatureS3Key: s3KeyOrEmpty,
    letterheadBackgroundS3Key: s3KeyOrEmpty,
  })
  .refine(
    (data) => {
      const p = data.primaryColor
      const a = data.accentColor
      // Server's `colorPaletteSchema` requires BOTH primary + accent
      // when palette is set. Either both empty (drop palette) or both
      // filled (set palette). One filled + one empty is invalid.
      const pSet = p !== ''
      const aSet = a !== ''
      return pSet === aSet
    },
    {
      message: t('brandingPage.validation.bothColours'),
      path: ['accentColor'],
    },
  )
  .refine(
    (data) => {
      const lines = parseAddressLines(data.addressLinesText)
      if (lines.length > 4) return false
      return lines.every((l) => l.length <= 120)
    },
    {
      message: t('brandingPage.validation.address'),
      path: ['addressLinesText'],
    },
  )
}

export type BrandingFormValues = z.infer<ReturnType<typeof makeBrandingFormSchema>>

// ============================================================================
// HELPERS
// ============================================================================

export function parseAddressLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
}

export function formValuesFromBranding(b: SchoolBrandingDto | null): BrandingFormValues {
  return {
    formalName: b?.formalName ?? '',
    tagline: b?.tagline ?? '',
    panNumber: b?.panNumber ?? '',
    vatNumber: b?.vatNumber ?? '',
    phone: b?.phone ?? '',
    email: b?.email ?? '',
    addressLinesText: (b?.addressLines ?? []).join('\n'),
    primaryColor: b?.colorPalette?.primary ?? '',
    accentColor: b?.colorPalette?.accent ?? '',
    logoS3Key: b?.logoS3Key ?? '',
    principalSignatureS3Key: b?.principalSignatureS3Key ?? '',
    letterheadBackgroundS3Key: b?.letterheadBackgroundS3Key ?? '',
  }
}

/**
 * Diff the form values against the loaded branding to compute the
 * partial PATCH body. Only fields that actually changed reach the wire.
 *
 * String fields: form `''` against initial-present-value → sends
 * `undefined` (operator cleared); the server `.optional()` strips
 * undefined fields from the stored row.
 *
 * NOTE: Zod's `.partial()` on the server treats missing keys as
 * "don't change." Sending `undefined` for a field is the same as
 * omitting it. So we just omit unchanged keys.
 */
export function formToPatch(
  values: BrandingFormValues,
  initial: SchoolBrandingDto | null,
): UpdateBrandingRequest {
  const patch: UpdateBrandingRequest = {}

  const stringField = (
    key: keyof Omit<UpdateBrandingRequest, 'addressLines' | 'colorPalette'>,
    formValue: string,
    initialValue: string | undefined,
  ) => {
    const next = formValue.trim() === '' ? undefined : formValue.trim()
    if (next === initialValue) return
    if (next === undefined && initialValue === undefined) return
    ;(patch as Record<string, unknown>)[key] = next
  }

  stringField('formalName', values.formalName, initial?.formalName)
  stringField('tagline', values.tagline, initial?.tagline)
  stringField('panNumber', values.panNumber, initial?.panNumber)
  stringField('vatNumber', values.vatNumber, initial?.vatNumber)
  stringField('phone', values.phone, initial?.phone)
  stringField('email', values.email, initial?.email)

  // Asset S3 keys (Sprint M3 phase 2). The form's value is the staged
  // key from a successful upload, OR the initial server-returned key
  // if the operator didn't touch the slot. Diff against initial so
  // unchanged slots are omitted from the PATCH (server treats omitted
  // as "leave alone"). Empty staged key vs unset initial means the
  // operator never picked a file — still omit.
  // NOTE phase-2 limitation: there's no "Remove existing asset" path
  // because the server's Zod schema for `*S3Key` uses `.min(1).optional()`
  // — sending empty string fails validation, and sending undefined is
  // indistinguishable from "no change." A dedicated remove-asset flow
  // is phase-3 work and requires server changes.
  stringField('logoS3Key', values.logoS3Key, initial?.logoS3Key)
  stringField(
    'principalSignatureS3Key',
    values.principalSignatureS3Key,
    initial?.principalSignatureS3Key,
  )
  stringField(
    'letterheadBackgroundS3Key',
    values.letterheadBackgroundS3Key,
    initial?.letterheadBackgroundS3Key,
  )

  const nextAddressLines = parseAddressLines(values.addressLinesText)
  const initialAddressLines = initial?.addressLines ?? []
  if (
    nextAddressLines.length !== initialAddressLines.length ||
    nextAddressLines.some((l, i) => l !== initialAddressLines[i])
  ) {
    patch.addressLines = nextAddressLines.length > 0 ? nextAddressLines : undefined
  }

  const nextPalette =
    values.primaryColor && values.accentColor
      ? { primary: values.primaryColor, accent: values.accentColor }
      : undefined
  const initialPalette = initial?.colorPalette
  const palettesEqual =
    !!nextPalette === !!initialPalette &&
    (!nextPalette ||
      (initialPalette &&
        nextPalette.primary === initialPalette.primary &&
        nextPalette.accent === initialPalette.accent))
  if (!palettesEqual) {
    patch.colorPalette = nextPalette
  }

  return patch
}

/**
 * One document colour (C-12): the school picks the primary; the accent is
 * not offered. The server needs both together, so the stored accent goes
 * back unchanged (the primary when none is stored), and clearing the
 * primary drops the palette.
 */
export function withDocumentColour(values: BrandingFormValues, initial: SchoolBrandingDto | null): BrandingFormValues {
  if (!values.primaryColor) return { ...values, accentColor: '' }
  return { ...values, accentColor: initial?.colorPalette?.accent || values.primaryColor }
}
