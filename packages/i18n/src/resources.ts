/**
 * Every translation, both languages, bundled statically — for tests and the
 * locale parity checks only. The app never imports this file: initI18n()
 * bundles the core namespaces and fetches module namespaces on demand
 * (config.ts), so the startup bundle does not carry every page's strings.
 */
import enCommon from "./locales/en/common.json";
import enAuth from "./locales/en/auth.json";
import enNav from "./locales/en/nav.json";
import enSettingsCore from "./locales/en/settings.json";
import enSettingsPages from "./locales/en/settings-pages.json";
import enDashboard from "./locales/en/dashboard.json";
import enErrors from "./locales/en/errors.json";
import enAcademics from "./locales/en/academics.json";
import enPeople from "./locales/en/people.json";
import enPayments from "./locales/en/payments.json";
import enPortal from "./locales/en/portal.json";
import enBranding from "./locales/en/branding.json";
import enIdentifiers from "./locales/en/identifiers.json";
import enCalendar from "./locales/en/calendar.json";
import enScheduling from "./locales/en/scheduling.json";
import enMessages from "./locales/en/messages.json";
import neCommon from "./locales/ne/common.json";
import neAuth from "./locales/ne/auth.json";
import neNav from "./locales/ne/nav.json";
import neSettingsCore from "./locales/ne/settings.json";
import neSettingsPages from "./locales/ne/settings-pages.json";
import neDashboard from "./locales/ne/dashboard.json";
import neErrors from "./locales/ne/errors.json";
import neAcademics from "./locales/ne/academics.json";
import nePeople from "./locales/ne/people.json";
import nePayments from "./locales/ne/payments.json";
import nePortal from "./locales/ne/portal.json";
import neBranding from "./locales/ne/branding.json";
import neIdentifiers from "./locales/ne/identifiers.json";
import neCalendar from "./locales/ne/calendar.json";
import neScheduling from "./locales/ne/scheduling.json";
import neMessages from "./locales/ne/messages.json";

const enSettings = { ...enSettingsCore, ...enSettingsPages };
const neSettings = { ...neSettingsCore, ...neSettingsPages };

export const I18N_RESOURCES = {
  en: {
    common: enCommon,
    auth: enAuth,
    nav: enNav,
    settings: enSettings,
    dashboard: enDashboard,
    errors: enErrors,
    academics: enAcademics,
    people: enPeople,
    payments: enPayments,
    portal: enPortal,
    branding: enBranding,
    identifiers: enIdentifiers,
    calendar: enCalendar,
    scheduling: enScheduling,
    messages: enMessages,
  },
  ne: {
    common: neCommon,
    auth: neAuth,
    nav: neNav,
    settings: neSettings,
    dashboard: neDashboard,
    errors: neErrors,
    academics: neAcademics,
    people: nePeople,
    payments: nePayments,
    portal: nePortal,
    branding: neBranding,
    identifiers: neIdentifiers,
    calendar: neCalendar,
    scheduling: neScheduling,
    messages: neMessages,
  },
} as const;
