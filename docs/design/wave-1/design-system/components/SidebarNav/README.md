# SidebarNav

The shell sidebar: items on the shell frame, the active item in a 24px-radius pill.

Production structure from `apps/shell/src/components/layout/Sidebar.tsx`, unchanged; only colour comes from the new tokens.

## What changes
- The active pill is the area's soft colour (`area-*-soft`) and the label and icon use the area's ink (`area-*-ink`), instead of the accent mixed at 14% with the label at 92% accent. The 92% accent labels are about 2.5:1 on white today; the inks pass AA in both themes.
- Area map: Home and Analytics teal, Academics violet, People orange, Finance gold, Messages blue, Ed-Fi red, Settings neutral. Inside a module the sub-nav keeps the module's colour, so the whole Finance sidebar answers in gold.
- The frame is `shell-page-bg` (daylight mint) instead of lavender #eef1f8.

## Consumer provides
- Items `{ id, label, icon, module }`; sections; the active id. Collapsed mode (68px) keeps the same pill colour behind the icon.
