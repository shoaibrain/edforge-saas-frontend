import { useHomeStore } from "../../stores/home.store";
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
export function Header({ rail = false }: { rail?: boolean }) {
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
      <div className="flex-1 flex items-center gap-2 px-4 min-w-0">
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
