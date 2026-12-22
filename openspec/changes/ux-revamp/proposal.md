# Proposal: Full UI/UX Revamp (Light Crisp Productivity)

## Why

ViDo's current UI prioritizes decorative dark blocks and repeated status badges over day-to-day usability: the top-bar search input (`Cmd+K`) and priority filter button are non-functional, `Archived` tasks have a route but no sidebar navigation link, `TaskCard` views lack one-click completion and quick actions, personal task details do not allow adding checkpoint notes, repeated demo badges appear in six places simultaneously, and clicking **Continue with Google** on the landing page routes through an unnecessary intermediate modal.

Users need a calm, light-first, crisp productivity interface across every surface where every visible control is genuinely clickable, responsive, keyboard-accessible, and consistent.

## What Changes

- **Design System Foundation (`ui-ux-pro-max-skill` guided)**: Establish a cohesive light-first crisp productivity token scale in `src/index.css` (surface elevation levels, subtle 1px hairline borders, typography hierarchy, spacing rhythm, accessible focus rings, and refined `blue`/`indigo`/`green` accent variables), removing ad-hoc hardcoded Tailwind grays/brights where semantic tokens apply.
- **Persistent Light Workspace Shell & Real Navigation (`workspace-shell`)**:
  - Replace the heavy dark sidebar with a refined, light, slim, collapsible left rail (plus a responsive slide-over drawer on mobile/tablet viewports).
  - Restore the missing **Archived** navigation link under Tasks (with live count) and unify **Settings** navigation behavior.
  - Eliminate repeated "DEMO" / "Preview Mode" badges across the sidebar, top bar, avatar, and hero card; keep only the single persistent top demo banner with the left-aligned **Back to Landing Page** button in `/preview`.
- **Functional Global TopBar Controls (`workspace-shell`)**:
  - Wire the global **Search tasks...** input (`Cmd+K` / `Ctrl+K` shortcut opens a quick-search command palette or filters tasks live across title, description, and category).
  - Wire the **Priority Filter** dropdown so users can filter by All / High / Medium / Low / None across views.
  - Consolidate user avatar menu actions (Profile, Theme Lab, Settings, Sign Out) cleanly with real click handlers and keyboard support.
- **Light Crisp Dashboard & Unified Clickable Task Items (`workspace-shell`)**:
  - Replace the heavy dark hero card in `HomeView` with a clean greeting header and flat, clickable metric strip (`Today`, `Needs Attention`, `Upcoming`, `Recently Completed`).
  - Unify `TaskRow` and `TaskCard` interactions so **every** view (Dashboard, Tasks, Today, Upcoming, Needs Attention, Completed, Archived) supports one-click completion toggle, accessible hover/focus quick actions (Edit / Archive / Restore / Delete), and clickable row/card detail inspection.
  - Ensure `ListView` category pills wrap gracefully on narrow viewports with custom categories.
- **Streamlined Modals & Checkpoint Creation (`workspace-shell`)**:
  - Add true keyboard focus trapping and Escape restoration to `TaskCreateModal` and `TaskDetailModal`.
  - Add quick due date/time presets (`Today`, `Tomorrow`, `End of day`) and optional `startDate` support to `TaskCreateModal`.
  - Replace raw timestamp strings with scannable human-readable dates in `TaskDetailModal`, and allow users to **add progress checkpoint notes** directly inside personal task details.
- **Calendar, Analytics & Team Space Alignment (`workspace-shell`, `team-workspaces`)**:
  - Align `CalendarView`, `AnalyticsView`, `TeamSpaceView`, `MilestoneRoadmap`, and `TeamTaskRow` with the new crisp light surface hierarchy, wrapping filter bars, scannable spacing, and accessible button states.
- **Landing Page Revamp & Direct Google Sign-In (`landing-page`)**:
  - **BREAKING (behavior change from Milestone 1 placeholder)**: Clicking **Continue with Google** on the landing page launches Google sign-in directly instead of opening an intermediate `NoticeModal`, while keeping the **Live Preview** link prominently beside it.
  - Refresh `LandingHeader`, `LandingHero`, `LandingPreview`, `LandingUseCases`, `LandingBenefits`, and `LandingFooter` with the crisp light productivity visual system and an updated light-first dashboard preview.
- **Style Lab Alignment (`style-lab`)**:
  - Keep all three accent candidates (`Cobalt Blue`, `Deep Indigo`, `Forest Green`) and update the showcase to reflect the refined tokens, light-rail surface swatches, interactive task row/card states, and high-visibility focus outlines.

## Capabilities

### New Capabilities
*(None — all requirements evolve existing durable capabilities.)*

### Modified Capabilities
- `workspace-shell`: Light collapsible/responsive sidebar with Archived link, functional global search (`Cmd+K`) and priority filter, single-source preview badge hygiene, flat metric strip replacing dark hero card, unified one-click task completion/actions across rows and cards, focus-trapped modals with due presets and add-checkpoint notes, and responsive Calendar/Analytics alignment.
- `landing-page`: Direct Google sign-in trigger bypassing `NoticeModal`, and crisp light visual refresh across header, hero, dashboard preview mockup, use cases, benefits, and footer.
- `style-lab`: Component showcase updated for the crisp light design tokens, surface hierarchy, and clickable task states while retaining all three accent candidates.
- `team-workspaces`: Consistent crisp light surface styling, wrapping controls, and accessible interactive states across team workspace header, milestone roadmap, and task rows.

## Impact

- **Branch Strategy**: All work lives on a new branch `feat/ux-revamp` created from `main`. Existing branches (`main`, `feat/ui-redesign`, `feat/ui-redesign-2`, `feat/intelligent-layer`) and the completed `openspec/changes/ui-redesign/` directory remain untouched.
- **Affected Files**:
  - Design tokens: `src/index.css`
  - UI primitives: `src/components/ui/` (strictly domain-agnostic)
  - Workspace shell & views: `src/features/workspace/*` and `src/features/workspace/views/*`
  - Teams UI: `src/features/teams/TeamSpaceView.tsx`, `MilestoneRoadmap.tsx`, `TeamTaskRow.tsx`, `CreateTeamModal.tsx`, `InviteMemberModal.tsx`, `TeamTaskCreateModal.tsx`, `NotificationBell.tsx`
  - Landing page: `src/features/landing/*`
  - Style lab: `src/features/style-lab/StyleLab.tsx`
  - Colocated tests across `src/components/ui/`, `src/features/workspace/`, `src/features/teams/`, `src/features/landing/`, `src/features/style-lab/`
- **Backend / APIs**: No breaking changes to NestJS endpoints, Prisma schema, or Firebase Auth emulator configuration.
- **Dependencies**: No mandatory runtime npm dependencies required (uses existing Lucide icons, Tailwind CSS v4, and React 19).
