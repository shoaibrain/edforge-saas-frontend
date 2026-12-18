/**
 * Person Validation Schemas
 * 
 * Composable Zod schemas for all person types.
 * These schemas can be used for form validation and API type inference.
 */

import { z } from 'zod'

// ============================================================================
// COMMON FIELD SCHEMAS
// ============================================================================

const nameSchema = z
  .string()
  .min(1, 'Required')
  .max(50, 'Must be 50 characters or less')
  .regex(/^[a-zA-Z\s'-]+$/, 'Only letters, spaces, hyphens, and apostrophes allowed')

const emailSchema = z
  .string()
  .min(1, 'Email is required')
  .email('Please enter a valid email address')

// ============================================================================
// USER PROFILE SCHEMA (Settings - My Account)
// ============================================================================

export const userAddressSchema = z.object({
  street: z.string().max(100).optional().or(z.literal('')),
  street2: z.string().max(100).optional().or(z.literal('')),
  city: z.string().max(50).optional().or(z.literal('')),
  state: z.string().max(50).optional().or(z.literal('')),
  postalCode: z.string().max(20).optional().or(z.literal('')),
  country: z.string().max(50).optional().or(z.literal('')),
  // #1628 R4B-6: Nepal's address parts and a landmark (edforge#498).
  province: z.string().max(50).optional().or(z.literal('')),
  district: z.string().max(50).optional().or(z.literal('')),
  municipality: z.string().max(100).optional().or(z.literal('')),
  wardNumber: z.string().max(10).optional().or(z.literal('')),
  landmark: z.string().max(120).optional().or(z.literal('')),
})

export const userProfileSchema = z.object({
  firstName: nameSchema,
  lastName: nameSchema,
  displayName: z.string().max(100).optional().or(z.literal('')),
  email: emailSchema,
  phone: z.string().max(30).optional().or(z.literal('')), // Include country code (e.g., "+1 555-123-4567")
  address: userAddressSchema.optional(),
})

// ============================================================================
// PASSWORD CHANGE SCHEMA (Settings - Security)
// ============================================================================

/**
 * Password validation rules (must match backend):
 * - At least 8 characters
 * - At least one uppercase letter (A-Z)
 * - At least one lowercase letter (a-z) 
 * - At least one digit (0-9)
 * - At least one special character from: !@#$%^&*(),.?":{}|<>
 * 
 * NOTE: Underscore (_) is NOT considered a special character by the backend
 */
const PASSWORD_SPECIAL_CHARS = '!@#$%^&*(),.?":{}|<>'

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be less than 128 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[!@#$%^&*(),.?":{}|<>]/, `Password must contain a special character (${PASSWORD_SPECIAL_CHARS})`),
  confirmPassword: z.string().min(1, 'Please confirm your password'),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
}).refine((data) => data.currentPassword !== data.newPassword, {
  message: 'New password must be different from current password',
  path: ['newPassword'],
})

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type UserProfileFormValues = z.infer<typeof userProfileSchema>
export type PasswordChangeFormValues = z.infer<typeof passwordChangeSchema>
