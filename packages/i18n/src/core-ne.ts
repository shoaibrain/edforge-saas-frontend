/**
 * The core namespaces in Nepali, one chunk fetched when Nepali is the
 * language (config.ts). English is bundled as the fallback, so a reader in
 * English never downloads these.
 */
import common from "./locales/ne/common.json";
import auth from "./locales/ne/auth.json";
import nav from "./locales/ne/nav.json";
import settings from "./locales/ne/settings.json";
import dashboard from "./locales/ne/dashboard.json";
import errors from "./locales/ne/errors.json";
import portal from "./locales/ne/portal.json";
import branding from "./locales/ne/branding.json";
import identifiers from "./locales/ne/identifiers.json";

export const CORE_NE = {
  common,
  auth,
  nav,
  settings,
  dashboard,
  errors,
  portal,
  branding,
  identifiers,
};
