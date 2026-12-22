# Design: Full UI/UX Revamp (Light Crisp Productivity)

## Context

See `proposal.md` — **Why** for the usability issues and motivation.

ViDo's design-system direction was generated using `nextlevelbuilder/ui-ux-pro-max-skill` (Minimalism & Swiss Style, Density `6/10`, Variance `3/10`, Motion `3/10`), combined with the repo's existing constraints (`AGENTS.md`, `FOLDER_STRUCTURE.md`):
- Tailwind CSS v4 with CSS custom properties (`--ink`, `--muted`, `--faint`, `--line`, `--surface`, `--canvas`, `--accent`, `--accent-soft`).
- Persistent top demo banner with left-aligned **Back to Landing Page** button in `/preview`.
- Live (`/workspace`) and preview (`/preview`) parity backed by shared components accepting `mode`/`basePath`.
- No new runtime backend APIs or Prisma schema changes required.

## Goals / Non-Goals

**Goals:**
- Deliver a unified **Light Crisp Productivity** interface across Workspace, Landing Page, Style Lab, Calendar, Analytics, and Team Space.
- Eliminate every dead/non-functional control in the workspace shell (`Search`, `⌘K`, `Priority Filter`, missing `Archived` nav item).
- Make every task item consistently clickable with one-click completion and accessible actions across both row and card views.
- Enforce WCAG-minded interaction rules from `ui-ux-pro-max-skill`: native `<button>`/`<nav>` semantics, `aria-label` on icon-only buttons, real modal focus traps with opener focus restoration, visible 2px focus rings unobscured by sticky headers (`scroll-padding-top`), `aria-live="polite"` feedback, `prefers-reduced-motion` support, and responsive layouts from `375px` to `1440px`.
- Respect `FOLDER_STRUCTURE.md` placement invariants (generic primitives in `src/components/ui/` with zero domain imports).

**Non-Goals:**
- Adding dark mode (deferred; light-first crisp productivity is the target).
- Adding new backend tables, NestJS endpoints, or real-time CRDT collaboration.
- Introducing drag-and-drop task reordering or recurring tasks.
- Modifying existing branches (`main`, `feat/ui-redesign`, `feat/ui-redesign-2`, `feat/intelligent-layer`) or `openspec/changes/ui-redesign/`.

## Decisions

### Decision 1: Design System Tokens (`ui-ux-pro-max-skill` Guided)
- **Choice**: Extend `src/index.css` with crisp light-first surface & elevation tokens while keeping all existing CSS variable names backwards-compatible:
  - Canvas/rail/surface ladder: `--canvas: #f7f8fa`, `--rail: #f3f4f6`, `--surface: #ffffff`, `--surface-hover: #f9fafb`, `--line: #e5e7eb`, `--line-strong: #d1d5db`
  - High-contrast text ladder (4.5:1+ on white/canvas): `--ink: #111827`, `--muted: #4b5563`, `--faint: #6b7280`
  - Status pairs: `--green`/`--green-soft`, `--amber`/`--amber-soft`, `--red`/`--red-soft`
  - Candidate accents retained: `blue` (`#2563eb` / `#305fdd` Cobalt Blue), `indigo` (`#4338ca` Deep Indigo), `green` (`#1f7a53` / `#247a56` Forest Green)
  - Typography: `Plus Jakarta Sans` (headings/UI body) + `JetBrains Mono` (dates, counts, `⌘K` keycaps) loaded cleanly in `index.html` with system-ui fallbacks so offline/tests never break.
  - Focus & scroll hygiene: `outline: 2px solid var(--accent); outline-offset: 2px`, `scroll-padding-top: 72px` (adjusted when demo banner is present), and `@media (prefers-reduced-motion: reduce)` resetting transitions/animations.
- **Alternatives Considered**:
  - *Adopt the generator's teal/orange palette*: Rejected because ViDo already offers user-selectable Cobalt Blue, Deep Indigo, and Forest Green accents verified in Style Lab.

### Decision 2: Light Collapsible Rail + Mobile Drawer (`WorkspaceSidebar`)
- **Choice**: Replace the permanently dark 240px+ sidebar with a subtle light rail (`bg-[var(--rail)]` with `border-r border-[var(--line)]`), collapsible to an icon-only rail on desktop (`w-16`, state saved in `localStorage`) and rendered as a slide-over accessible drawer with backdrop + Escape close on viewports below `lg` (`<1024px`). Restore the **Archived** task link in the Tasks group alongside All, Today, Upcoming, Needs Attention, and Completed. Unify **Settings** as a single route/modal entry with consistent active styling.
- **Alternatives Considered**:
  - *Keep dark sidebar*: Rejected per user choice (Direction 1: Light Crisp Productivity) to remove heavy dark contrast blocks and let the light surface hierarchy breathe.

### Decision 3: Single-Source Preview Hygiene
- **Choice**: Keep the persistent top demo preview banner (`<aside aria-label="Demo environment announcement">`) with the left-aligned **Back to Landing Page** button in `/preview`. Remove all duplicate "DEMO", "Interactive Preview", "Preview Mode", and "Sample Data" badges from the sidebar header, top bar breadcrumb, avatar, and dashboard greeting.
- **Rationale**: Eliminates visual clutter while strictly preserving the `AGENTS.md` demo banner invariant.

### Decision 4: Real Global Search (`⌘K`) & Priority Filter State Lifted to `WorkspaceLayout`
- **Choice**: Lift `searchQuery` and `priorityFilter` state into `WorkspaceLayout.tsx` and pass them into `WorkspaceTopBar` and active views (`HomeView`, `ListView`).
  - Typing in the top-bar search input filters displayed tasks live across `title`, `description`, and `category` (with an inline clear button).
  - Pressing `Cmd+K` (macOS) or `Ctrl+K` (Windows/Linux) focuses the search input or opens a lightweight keyboard-navigable quick-jump dialog showing matching tasks and view shortcuts.
  - Clicking the Priority Filter control opens a real accessible menu (`All`, `High`, `Medium`, `Low`, `None`) with `aria-pressed`/checked state and active-filter visual indicator.
- **Alternatives Considered**:
  - *Keep topbar search preview-only*: Rejected because non-functional controls were a primary source of user frustration.

### Decision 5: Flat Metric Strip & Unified Clickable Task Items
- **Choice**:
  - Replace the dark navy hero card in `HomeView` with a compact greeting header and a crisp 4-column flat metric strip of native `<button>` elements (`aria-pressed` on the active filter tab: Today, Needs Attention, Upcoming, Recently Completed). Keep the `HomeView` section limits intact (max 5 Today, max 3 Needs Attention, max 3 Upcoming, max 3 Recently Completed; hide Recently Completed when empty).
  - Upgrade both `TaskRow` and `TaskCard` to support:
    - A semantic `<button>` quick-complete checkbox (with `e.stopPropagation()` so clicking it toggles completion without opening the modal; disabled/hidden gracefully when `onToggle` is omitted).
    - Visible-on-hover **and** visible-on-focus-within quick action buttons (Open/Edit, Archive/Restore where supported, Delete) using real `<button>` elements with `aria-label` — never hover-only hidden interactivity.
    - Clean scannable metadata (human-formatted due date, category pill, priority indicator, checkpoint count).

### Decision 6: Reusable Modal Focus Trap & Personal Task Checkpoint Authoring
- **Choice**: Add a small, domain-agnostic `useFocusTrap` hook or `ModalShell` primitive in `src/components/ui/` that handles:
  - Saving `document.activeElement` on open and restoring focus on close.
  - Trapping `Tab` and `Shift+Tab` inside focusable descendants.
  - Closing on `Escape` (when not mid-mutation).
  - `role="dialog"`, `aria-modal="true"`, backdrop click dismissal.
- Upgrade `TaskCreateModal`:
  - Add quick due-date presets (`Today`, `Tomorrow`, `Next Week`) and time preset (`End of day`).
  - Surface optional `startDate` cleanly.
- Upgrade `TaskDetailModal`:
  - Format dates human-readably (e.g., `17 Nov 2026 · 14:30`, no raw seconds).
  - Add an inline **Add checkpoint note** input + submit button (persisted via `onUpdateTask` in live mode and local state in preview mode) so ViDo's core progress-tracking workflow is actually usable on personal tasks.

### Decision 7: Landing Page Direct Google Sign-In
- **Choice**: On `LandingHeader` and `LandingHero`, clicking **Continue with Google** / **Sign In** calls `handleSignIn()` directly (launching Firebase Auth popup) instead of opening `NoticeModal`. Keep `Live Preview` clearly visible beside it so visitors can still enter `/preview` without signing in. Preserve graceful error banners when the emulator is offline or popup is closed.
- **Alternatives Considered**:
  - *Keep `NoticeModal`*: Rejected because it was an obsolete Milestone 1 placeholder adding unnecessary click friction now that Firebase Auth emulator sign-in is implemented.

### Decision 8: Consistent Alignment Across Secondary Views
- **CalendarView**: Clean light surface cards, wrapping toolbar, clearer distinction between tasks and calendar events, crisp today highlight.
- **AnalyticsView**: Crisp stat cards matching the Dashboard metric strip, accessible target inputs, legible contrast on progress bars and charts.
- **TeamSpaceView / MilestoneRoadmap / TeamTaskRow**: Replace harsh dark/saturated borders with the unified light crisp palette, wrapping filter controls, consistent button hierarchy, and clear role badges (`Lead` / `Assignee`).
- **StyleLab**: Add swatches for the new light surface ladder (`--canvas`, `--rail`, `--surface`, `--line`), showcase clickable `Button`, `Badge`, `Input`, and sample task row/card states across all three accents.

## Risks / Trade-offs

- **[Risk] Existing unit/integration tests assert old dark-shell text, `NoticeModal`, or duplicate preview badges** → Mitigation: Update only assertions tied to intentional UX changes (e.g., direct sign-in call, Archived sidebar item, `<button>` metric tiles, real search/filter behavior), while preserving all functional invariants and keeping 100% of test suites passing.
- **[Risk] Google Fonts network import fails in offline/test environments** → Mitigation: Define clean system font fallbacks (`'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif`) so rendering and tests never block or degrade offline.
- **[Risk] Adding a mobile sidebar drawer could interfere with desktop resizing** → Mitigation: Use responsive CSS breakpoints (`lg:` keeps the resizable light rail; `< lg` renders a slide-over drawer triggered by a top-bar menu button).
- **[Risk] `Archived` filter count or preview fixture editing** → Mitigation: Reuse the existing `views.archived` filter in `WorkspaceLayout.tsx` and keep `preview` checkpoint additions purely in React state (no backend mutation).

## Migration Plan

1. Work exclusively on branch `feat/ux-revamp` (branched from `main`).
2. Update tokens & generic UI primitives first (`src/index.css`, `index.html`, `src/components/ui/`).
3. Upgrade workspace shell (`WorkspaceSidebar`, `WorkspaceTopBar`, `WorkspaceLayout`).
4. Upgrade task components, views, and modals (`TaskRow`, `TaskCard`, `TaskCreateModal`, `TaskDetailModal`, `HomeView`, `ListView`, `CalendarView`, `AnalyticsView`).
5. Align Team Space components (`src/features/teams/`).
6. Refresh Landing Page (with direct Google sign-in) and Style Lab.
7. Run mandatory verification: `npm run typecheck`, `npm test`, `npm run build` (and visually inspect at `http://localhost:5173/`).
8. Push `feat/ux-revamp` to origin when verified (leaving all other branches untouched).
