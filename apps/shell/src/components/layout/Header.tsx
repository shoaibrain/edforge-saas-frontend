import { useAuthStore } from "../../stores/auth.store";
import { useHomeStore } from "../../stores/home.store";
import { useAppStore } from "../../stores/app.store";
import { useTranslation } from "@edforge/i18n";
import { getGreeting } from "../../lib/greeting";
import { formatSchoolDate, schoolToday } from "@edforge/date-utils";
import { useSettings } from "../../lib/shell-context";

import { Breadcrumbs } from "./Breadcrumbs";
import { SchoolSwitcher } from "./SchoolSwitcher";
import { UserMenu } from "./UserMenu";

// ============================================================================
// HAMBURGER BUTTON
// ============================================================================

function HamburgerButton() {
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const { t: tNav } = useTranslation("nav");

  return (
    <button
      onClick={toggleSidebar}
      className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-colors duration-150 cursor-pointer hover:bg-[var(--shell-ni-hover)]"
      aria-label={collapsed ? tNav("expandSidebar") : tNav("collapseSidebar")}
    >
      <div className="flex flex-col gap-1">
        <span
          className="block w-5 h-[1.8px] rounded-sm bg-[var(--shell-hbg-line)]"
          style={{ transition: "background 0.3s" }}
        />
        <span
          className="block w-5 h-[1.8px] rounded-sm bg-[var(--shell-hbg-line)]"
          style={{ transition: "background 0.3s" }}
        />
        <span
          className="block w-5 h-[1.8px] rounded-sm bg-[var(--shell-hbg-line)]"
          style={{ transition: "background 0.3s" }}
        />
      </div>
    </button>
  );
}

// ============================================================================
// V2 HOME TOPBAR CENTER — Greeting + Date
// ============================================================================

function HomeTopbarCenter() {
  const user = useAuthStore((s) => s.user);
  const { t, i18n } = useTranslation("dashboard");
  const settings = useSettings();

  const firstName = user?.displayName || user?.name?.split(" ")[0];
  const greeting = getGreeting(firstName, t);

  const dateDisplay = formatSchoolDate(schoolToday(settings.timezone), "weekday", {
    calendar: settings.calendarSystem,
    language: i18n.language,
    secondary: true,
  });

  return (
    <div className="flex items-center gap-0 min-w-0">
      <span
        className="text-[13.5px] font-medium text-[color:var(--shell-text-1)]"
        style={{ transition: "color 0.3s" }}
      >
        {greeting}
      </span>
      <span
        className="text-xs ml-[10px] pl-[10px] border-l text-[color:var(--shell-text-4)] border-[var(--shell-border-color)]"
        style={{ transition: "color 0.3s, border-color 0.3s" }}
      >
        {dateDisplay}
      </span>
    </div>
  );
}

// ============================================================================
// MAIN HEADER COMPONENT — Shell V2 Three-Zone Layout
// ============================================================================

export function Header() {
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const isHomeV2 = useHomeStore((s) => s.isHomeV2Active);
  const { t: tNav } = useTranslation("nav");

  return (
    <header
      className="fixed top-0 left-0 right-0 z-[45] flex items-center h-[var(--shell-topbar-h)] bg-[var(--shell-page-bg)]"
      style={{ transition: "background 0.3s" }}
      aria-label={tNav("globalHeader")}
    >
      {/* LEFT ZONE: width tracks sidebar for visual alignment */}
      <div
        className={`flex items-center gap-1 flex-shrink-0 overflow-hidden pl-4 ${collapsed ? "w-[var(--shell-sidebar-w-collapsed)]" : "w-[var(--shell-sidebar-w)]"}`}
        style={{ transition: "width var(--shell-transition)" }}
      >
        <HamburgerButton />
        {!collapsed && <SchoolSwitcher />}
      </div>

      {/* CENTER ZONE: Greeting (home) or Breadcrumbs (modules) — flex:1 */}
      <div className="flex-1 flex items-center px-4 min-w-0">
        {isHomeV2 ? <HomeTopbarCenter /> : <Breadcrumbs />}
      </div>

      {/* RIGHT ZONE: the avatar menu (appearance, language, your pages, sign out) */}
      <div className="flex items-center flex-shrink-0 pr-4">
        <UserMenu />
      </div>
    </header>
  );
}
