import { PanelLeft } from "lucide-react";
import { Tooltip } from "@edforge/ui";
import { useHomeStore } from "../../stores/home.store";
import { shortcutLabel } from "../../lib/sidebar-collapse";
import { useTranslation } from "@edforge/i18n";
import { useHomeGreeting } from "../../hooks/useHomeGreeting";

import { Breadcrumbs } from "./Breadcrumbs";
import { SchoolSwitcher } from "./SchoolSwitcher";
import { UserMenu } from "./UserMenu";

// ============================================================================
// V2 HOME TOPBAR CENTER — Greeting + Date
// ============================================================================

function HomeTopbarCenter() {
  const { greeting, date } = useHomeGreeting();

  return (
    <div className="flex items-center gap-0 min-w-0">
      <span
        className="text-[13.5px] font-medium text-[color:var(--shell-text-1)] md:max-lg:text-[0.9375rem]"
        style={{ transition: "color 0.3s" }}
      >
        {greeting}
      </span>
      <span
        className="text-xs ml-[10px] pl-[10px] border-l text-[color:var(--shell-text-3)] border-[var(--shell-border-color)] md:max-lg:text-[0.8125rem]"
        style={{ transition: "color 0.3s, border-color 0.3s" }}
      >
        {date}
      </span>
    </div>
  );
}

// ============================================================================
// MAIN HEADER COMPONENT — Shell V2 Three-Zone Layout
// ============================================================================

/**
 * Tablet / desktop header. `rail` (tablet) narrows the left zone to the 68px
 * icon rail, so the school switcher moves beside the breadcrumbs as a compact
 * trigger. Phones use PhoneHeader instead.
 */
/** The desktop's sidebar toggle (Round 4 C-10): a 36px icon button, its name and shortcut in the tooltip. */
function SidebarToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { t } = useTranslation("nav");
  const label = collapsed ? t("sidebarToggle.show") : t("sidebarToggle.hide");
  const shortcut = shortcutLabel(typeof navigator === "undefined" ? "" : navigator.platform);
  return (
    <Tooltip content={`${label} (${shortcut})`} side="bottom">
      <button
        type="button"
        onClick={onToggle}
        aria-label={label}
        aria-expanded={!collapsed}
        aria-keyshortcuts="Meta+Backslash Control+Backslash"
        data-sidebar-toggle=""
        className="grid h-9 w-9 flex-none place-items-center rounded-lg text-[var(--shell-text-2)] transition-colors hover:bg-[var(--shell-ni-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--border-focus))]"
      >
        <PanelLeft aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
      </button>
    </Tooltip>
  );
}

export function Header({
  rail = false,
  sidebar,
}: {
  rail?: boolean;
  /** Desktop only: the sidebar's state and its toggle. A tablet always has the rail. */
  sidebar?: { collapsed: boolean; onToggle: () => void };
}) {
  const isHomeV2 = useHomeStore((s) => s.isHomeV2Active);
  const { t: tNav } = useTranslation("nav");

  return (
    <header
      className="fixed top-0 left-0 right-0 z-[45] flex items-center h-[var(--shell-topbar-h)] bg-[var(--shell-page-bg)]"
      style={{ transition: "background 0.3s" }}
      aria-label={tNav("globalHeader")}
    >
      {/* LEFT ZONE: width tracks the sidebar for visual alignment */}
      <div
        className={`flex items-center gap-1 flex-shrink-0 overflow-hidden pl-4 ${rail ? "w-[var(--shell-sidebar-w-collapsed)]" : "w-[var(--shell-sidebar-w)]"}`}
      >
        {!rail && <SchoolSwitcher />}
      </div>

      {/* CENTER ZONE: Greeting (home) or Breadcrumbs (modules) — flex:1 */}
      <div className={`flex-1 flex items-center gap-2 min-w-0 ${sidebar ? "pl-2 pr-4" : "px-4"}`}>
        {/* The toggle leads the content's own bar, so the school's name keeps the sidebar's whole width. */}
        {sidebar && <SidebarToggle collapsed={sidebar.collapsed} onToggle={sidebar.onToggle} />}
        {rail && <SchoolSwitcher compact />}
        {isHomeV2 ? <HomeTopbarCenter /> : <Breadcrumbs />}
      </div>

      {/* RIGHT ZONE: the avatar menu (appearance, language, your pages, sign out) */}
      <div className="flex items-center flex-shrink-0 pr-4">
        <UserMenu />
      </div>
    </header>
  );
}
