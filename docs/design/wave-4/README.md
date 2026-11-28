# Wave 4 design handoffs

Wave 4 carries two redesigns: Settings and the shell around it, and People (staff).

## Settings and Shell

Wave 4 redesigns Settings and the shell around it: the avatar menu, the school switcher and the Settings sidebar. The owner approved the canvas (rev 3.1, 11 boards) and its plan on 27 Nov 2026. The work lands as tickets SS0 to SS13, committed in three checkpoints on the tracking branch `epic/settings-shell`, whose single PR to `main` is the preview.

**Build brief (27 Nov 2026).** The [implementation plan](specs/settings-shell-implementation-plan.md), revision 2, governs the build: three checkpoints on this branch under the HQ coordination and compute-cost directive. The reviewed [proposal](specs/settings-shell-proposal.md) is the record of the business rules and the four director reviews.

| What | Where |
| --- | --- |
| Proposal for review, revision 2 (business rules, backend gaps, checks, releases, reviews) | [specs/settings-shell-proposal.md](specs/settings-shell-proposal.md) |
| Implementation plan, revision 2: the build brief (delivery, file scope, backend state, tickets) | [specs/settings-shell-implementation-plan.md](specs/settings-shell-implementation-plan.md) |
| What ships today (routes, endpoints, parts, tests) | [specs/settings-shell-code-facts.md](specs/settings-shell-code-facts.md) |
| Board sources | [settings-shell/](settings-shell/) |

### Reading the boards

The boards are design-canvas sources, not standalone pages: they need the canvas runtime to render. Read them as annotated markup.

- `{{name}}` is a value; its data, including every state and label, is in the `class Component` script at the bottom of each file.
- `<sc-if value>` shows its children when the value is true. `<sc-for list as>` repeats them.
- `edforge/settings.css` holds every class the boards use, with the rev 3 rules in its header comment. `edforge/tokens.css` is a copy of the theme tokens.

| Board | Page |
| --- | --- |
| `Main.dc.html` | Settings home, school switcher, avatar menu (persona tweak: Organization admin, Principal, Teacher and parent) |
| `Profile.dc.html` | Your profile |
| `Preferences.dc.html` | Preferences, with Notifications |
| `Security.dc.html` | Sign-in & security, with the two-step dialog |
| `Workspace.dc.html` | Workspace |
| `Organization.dc.html` | Organization |
| `School.dc.html` | A school's profile (status tweak: Active, Setting up) |
| `Branding.dc.html` | Branding |
| `Access.dc.html` | Users & access |
| `Roles.dc.html` | Roles & permissions |
| `Activity.dc.html` | Activity |

The names, counts and schools on the boards are made up for the Scoggins test tenant. Production is the source of truth for behaviour; where a board and the shipped page differ, the PR says why.

## People

Wave 4 redesigns the People module (staff) in the language of the newest Finance and Academics screens. The design lives in two claude.ai artifacts, where the owner reviews it with comments. These are private until shared from each page's Share menu.

| What | Where |
| --- | --- |
| Interactive canvas: Overview, Staff + quick look, Profile (6 tabs), Add staff, Leave, Lifecycle moments, Phone | EdForge People redesign: https://claude.ai/artifact/6AQrMYH74Nt3E5sMH7N7DQ |
| Design system: tokens (from `packages/theme/src/base.css`, Daylight + Dusk), brand book, People rules, 19 component cards | EdForge Design System: https://claude.ai/artifact/CyF3vteaqLHUsYEMTxqVPL |
| Implementation plan | [specs/people-implementation-plan.md](specs/people-implementation-plan.md) |

In the canvas, press Play to click through: rows open the quick look, flags and chips filter, tabs switch, and leave requests can be approved. Tweaks › Dusk shows the dark theme. The figures, staff and dates are made up for the Scoggins test tenant (Friday, 12 Mangsir 2083). A dashed "needs backend" marks anything the server can't back yet.
