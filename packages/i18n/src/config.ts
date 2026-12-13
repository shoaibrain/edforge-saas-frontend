/**
 * i18next Configuration
 *
 * Initializes the i18n instance for the EdForge platform.
 * Supports English (en) and Nepali (ne) with browser language detection.
 *
 * All micro-frontends share a single i18next instance via Module Federation
 * singleton config, so language changes propagate globally.
 */

import i18n, { type BackendModule, type ResourceLanguage } from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

// English translations
import enCommon from "./locales/en/common.json";
import enAuth from "./locales/en/auth.json";
import enNav from "./locales/en/nav.json";
import enSettings from "./locales/en/settings.json";
import enDashboard from "./locales/en/dashboard.json";
import enErrors from "./locales/en/errors.json";
import enPortal from "./locales/en/portal.json";
import enBranding from "./locales/en/branding.json";
import enIdentifiers from "./locales/en/identifiers.json";

// Nepali translations
import neCommon from "./locales/ne/common.json";
import neAuth from "./locales/ne/auth.json";
import neNav from "./locales/ne/nav.json";
import neSettings from "./locales/ne/settings.json";
import neDashboard from "./locales/ne/dashboard.json";
import neErrors from "./locales/ne/errors.json";
import nePortal from "./locales/ne/portal.json";
import neBranding from "./locales/ne/branding.json";
import neIdentifiers from "./locales/ne/identifiers.json";

export const SUPPORTED_LANGUAGES = ["en", "ne"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  ne: "नेपाली",
};

export const NAMESPACES = [
  "common",
  "auth",
  "nav",
  "settings",
  "dashboard",
  "errors",
  "academics",
  "people",
  "payments",
  "portal",
  "branding",
  "identifiers",
  "calendar",
  "scheduling",
] as const;
export type Namespace = (typeof NAMESPACES)[number];

/** Namespaces every screen can need: bundled, so the shell never shows a raw key. */
const CORE_RESOURCES = {
  en: {
    common: enCommon,
    auth: enAuth,
    nav: enNav,
    settings: enSettings,
    dashboard: enDashboard,
    errors: enErrors,
    portal: enPortal,
    branding: enBranding,
    identifiers: enIdentifiers,
  },
  ne: {
    common: neCommon,
    auth: neAuth,
    nav: neNav,
    settings: neSettings,
    dashboard: neDashboard,
    errors: neErrors,
    portal: nePortal,
    branding: neBranding,
    identifiers: neIdentifiers,
  },
};

/**
 * Module namespaces (#711 PR-6): about 890 KB raw of strings only Academics,
 * People and Finance pages use. Fetched on demand in the active language —
 * the shell preloads one with its module (loadNamespaces) so no key flashes.
 */
export const LAZY_NAMESPACES = ["academics", "people", "payments", "calendar", "scheduling"] as const;
type LazyNamespace = (typeof LAZY_NAMESPACES)[number];
type Loader = () => Promise<{ default: ResourceLanguage }>;

const LAZY_LOADERS: Record<SupportedLanguage, Record<LazyNamespace, Loader>> = {
  en: {
    academics: () => import("./locales/en/academics.json"),
    people: () => import("./locales/en/people.json"),
    payments: () => import("./locales/en/payments.json"),
    calendar: () => import("./locales/en/calendar.json"),
    scheduling: () => import("./locales/en/scheduling.json"),
  },
  ne: {
    academics: () => import("./locales/ne/academics.json"),
    people: () => import("./locales/ne/people.json"),
    payments: () => import("./locales/ne/payments.json"),
    calendar: () => import("./locales/ne/calendar.json"),
    scheduling: () => import("./locales/ne/scheduling.json"),
  },
};

const lazyNamespaceBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language, namespace, callback) {
    const load = LAZY_LOADERS[language as SupportedLanguage]?.[namespace as LazyNamespace];
    if (!load) return callback(null, {});
    load().then(
      (module) => callback(null, module.default),
      (error: unknown) => callback(error instanceof Error ? error : new Error(String(error)), false),
    );
  },
};

let bundledResources: Record<string, Record<string, ResourceLanguage>> = CORE_RESOURCES;

/**
 * Tests only: bundle every namespace (from `@edforge/i18n/resources`) so a
 * later initI18n() is synchronous and complete, exactly as before the split.
 */
export function bundleAllNamespaces(resources: Record<string, Record<string, ResourceLanguage>>) {
  bundledResources = resources;
}

/** Fetch module namespaces (no-op once loaded); await it before rendering their pages. */
export function loadNamespaces(...namespaces: LazyNamespace[]): Promise<void> {
  return i18n.loadNamespaces(namespaces);
}

/**
 * Initialize the i18next instance.
 * Safe to call multiple times — subsequent calls are no-ops if already initialized.
 */
export function initI18n() {
  if (i18n.isInitialized) return i18n;

  i18n
    .use(LanguageDetector)
    .use(lazyNamespaceBackend)
    .use(initReactI18next)
    .init({
      resources: bundledResources,
      partialBundledLanguages: true,
      fallbackLng: "en",
      supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
      defaultNS: "common",
      ns: Object.keys(bundledResources.en),
      interpolation: {
        escapeValue: false, // React already handles XSS
      },
      detection: {
        order: ["localStorage", "navigator"],
        lookupLocalStorage: "edforge-language",
        caches: ["localStorage"],
      },
      react: {
        useSuspense: false, // We handle loading states manually
      },
    });

  return i18n;
}

export { i18n };
