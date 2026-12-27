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
  "messages",
] as const;
export type Namespace = (typeof NAMESPACES)[number];

/**
 * Namespaces every screen can need. English is bundled, so the shell never
 * shows a raw key; Nepali is one chunk (core-ne.ts) fetched when Nepali is
 * the language, before the first render (`i18nReady`) or on a switch.
 */
const CORE_RESOURCES: Record<string, Record<string, ResourceLanguage>> = {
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
};

/**
 * Module namespaces (#711 PR-6): about 890 KB raw of strings only Academics,
 * People and Finance pages use. Fetched on demand in the active language —
 * the shell preloads one with its module (loadNamespaces) so no key flashes.
 */
export const LAZY_NAMESPACES = ["academics", "people", "payments", "calendar", "scheduling", "messages"] as const;
type LazyNamespace = (typeof LAZY_NAMESPACES)[number];
type Loader = () => Promise<{ default: ResourceLanguage }>;

const LAZY_LOADERS: Record<SupportedLanguage, Record<LazyNamespace, Loader>> = {
  en: {
    academics: () => import("./locales/en/academics.json"),
    people: () => import("./locales/en/people.json"),
    payments: () => import("./locales/en/payments.json"),
    calendar: () => import("./locales/en/calendar.json"),
    scheduling: () => import("./locales/en/scheduling.json"),
    messages: () => import("./locales/en/messages.json"),
  },
  ne: {
    academics: () => import("./locales/ne/academics.json"),
    people: () => import("./locales/ne/people.json"),
    payments: () => import("./locales/ne/payments.json"),
    calendar: () => import("./locales/ne/calendar.json"),
    scheduling: () => import("./locales/ne/scheduling.json"),
    messages: () => import("./locales/ne/messages.json"),
  },
};

const CORE_LOADERS: Partial<Record<SupportedLanguage, () => Promise<Record<string, ResourceLanguage>>>> = {
  ne: () => import("./core-ne").then((m) => m.CORE_NE),
};

function loaderFor(language: string, namespace: string): Loader | undefined {
  const lazy = LAZY_LOADERS[language as SupportedLanguage]?.[namespace as LazyNamespace];
  if (lazy) return lazy;
  const core = CORE_LOADERS[language as SupportedLanguage];
  if (!core) return undefined;
  return () => core().then((all) => ({ default: all[namespace] ?? {} }));
}

const lazyNamespaceBackend: BackendModule = {
  type: "backend",
  init() {},
  read(language, namespace, callback) {
    const load = loaderFor(language, namespace);
    if (!load) return callback(null, {});
    load().then(
      (module) => callback(null, module.default),
      (error: unknown) => callback(error instanceof Error ? error : new Error(String(error)), false),
    );
  },
};

/**
 * The words only the Settings, school setup and roles pages use, kept out of
 * the first load. They join the `settings` namespace, so keys don't change;
 * the router loads them with those pages (loadSettingsWords).
 */
const SETTINGS_PAGE_LOADERS: Record<SupportedLanguage, Loader> = {
  en: () => import("./locales/en/settings-pages.json"),
  ne: () => import("./locales/ne/settings-pages.json"),
};
let followingLanguage = false;

async function addSettingsWords(language: string | undefined): Promise<void> {
  const known: SupportedLanguage = language?.startsWith("ne") ? "ne" : "en";
  const words = await SETTINGS_PAGE_LOADERS[known]();
  i18n.addResourceBundle(known, "settings", words.default, true, false);
}

/** Await before rendering a page that shows them; a later language change brings its own. */
export function loadSettingsWords(): Promise<void> {
  if (!followingLanguage) {
    followingLanguage = true;
    i18n.on("languageChanged", (language) => {
      if (i18n.getResource(i18n.resolvedLanguage ?? language, "settings", "wizard")) return;
      // Announce the language again once its words are in, so the page redraws.
      void addSettingsWords(language).then(() => i18n.emit("languageChanged", language));
    });
  }
  return ready.then(() => addSettingsWords(i18n.resolvedLanguage));
}

let bundledResources: Record<string, Record<string, ResourceLanguage>> = CORE_RESOURCES;
let ready: Promise<unknown> = Promise.resolve();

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

  ready = i18n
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

/** Resolves once the first language's core strings are in: render after it, so Nepali never flashes English. */
export function i18nReady(): Promise<unknown> {
  return ready;
}

export { i18n };
