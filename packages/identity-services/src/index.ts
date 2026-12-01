/**
 * @edforge/identity-services
 *
 * Identity-domain frontend service layer: branding + (forthcoming)
 * PDF-templates + (forthcoming) PDF jobs. Symmetric in shape to
 * `@edforge/finance-services` (services + React Query hooks).
 */

// Types — local mirrors until M0.9 promotes them to @aibrains/shared-types
export type {
  HexColor,
  ColorPaletteDto,
  SchoolBrandingDto,
  BrandingAssetUrls,
  BrandingResponse,
  UpdateBrandingRequest,
  BrandingAssetType,
  PresignedUploadRequest,
  PresignedUploadResponse,
} from './types'
// Constants — kept as values not types so consumers can read the
// allowlist + size caps without re-declaring.
export {
  BRANDING_ASSET_TYPES,
  BRANDING_ASSET_MIME_ALLOWLIST,
  BRANDING_ASSET_MAX_BYTES,
} from './types'

// Services
export {
  getBranding,
  updateBranding,
  presignBrandingUpload,
  uploadAssetToS3,
} from './services/branding.service'

// Hooks
export {
  brandingKeys,
  useSchoolBranding,
  useUpdateBranding,
} from './hooks/useBranding'
export {
  usePresignedAssetUpload,
  runAssetUpload,
  type AssetUploadVariables,
  type AssetUploadResult,
} from './hooks/usePresignedAssetUpload'
