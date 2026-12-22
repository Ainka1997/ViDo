# Tasks: Full UI/UX Revamp (Light Crisp Productivity)

## 1. Design System Tokens & Generic UI Primitives

- [x] 1.1 Update `src/index.css` and `index.html` with crisp light-first surface tokens (`--canvas`, `--rail`, `--surface`, `--surface-hover`, `--line`, `--line-strong`), WCAG-compliant ink/muted/faint contrast, `Plus Jakarta Sans` + `JetBrains Mono` font stack with system fallbacks, `scroll-padding-top`, and `prefers-reduced-motion` support; verify all three `[data-accent]` palettes remain defined and render cleanly.
- [x] 1.2 Add a reusable, domain-agnostic `useFocusTrap` hook (exported from `src/components/ui/index.ts`) and refine `Button`, `Badge`, `Card`, and `Input` styling to crisp light tokens with 2px visible focus rings and `cursor-pointer` affordances; verify colocated tests in `src/components/ui/ui.test.tsx` pass including Tab/Shift+Tab trapping and focus restoration.

## 2. Workspace Shell, Real Navigation & Global TopBar

- [x] 2.1 Refactor `src/features/workspace/WorkspaceSidebar.tsx` into a light crisp collapsible left rail (persisted collapse state in `localStorage`) with a responsive slide-over drawer below `lg` (`Escape` dismissible), restore the missing **Archived** task link with live count, unify **Settings** navigation, and remove duplicate demo badges; update `WorkspaceSidebar.test.tsx` to cover Archived navigation, collapse toggle, and mobile drawer behavior.
- [x] 2.2 Refactor `src/features/workspace/WorkspaceTopBar.tsx` into a clean light utility bar with live global search input (`Cmd+K` / `Ctrl+K` shortcut + clear button), functional Priority Filter menu (`All`, `High`, `Medium`, `Low`, `None`), mobile menu trigger button, NotificationBell, accessible user profile menu, and zero duplicate preview badges; update `WorkspaceTopBar.test.tsx` to verify search, shortcut, and priority filter interactions.
- [x] 2.3 Lift `searchQuery` and `priorityFilter` state into `src/features/workspace/WorkspaceLayout.tsx`, wire them to `WorkspaceTopBar`, `HomeView`, and `ListView`, add `aria-live="polite"` toast announcements, and connect `onAddCheckpoint` / `onToggleTask` handlers cleanly for both preview and live modes; verify navigation across all routes keeps the persistent demo banner with left-aligned **Back to Landing Page** button in `/preview`.

## 3. Crisp Dashboard, Unified Clickable Task Items & Modals

- [x] 3.1 Replace the dark hero card in `src/features/workspace/views/HomeView.tsx` with a light greeting header and flat semantic `<button>` 4-tile metric strip (`aria-pressed` active state), integrate global `searchQuery` / `priorityFilter`, and preserve section limits (`Today <= 5`, `Needs Attention <= 3`, `Upcoming <= 3`, `Recently Completed <= 3`, hidden when empty); verify `WorkspaceViewsAndModals.test.tsx` assertions pass.
- [x] 3.2 Upgrade `src/features/workspace/TaskRow.tsx` and `src/features/workspace/TaskCard.tsx` with unified crisp light styling, a native one-click completion toggle button on both rows and cards (preventing event bubbling into the modal), and keyboard-focusable quick actions with explicit `aria-label` names; add unit tests covering quick-complete and keyboard activation in `WorkspaceViewsAndModals.test.tsx`.
- [x] 3.3 Update `src/features/workspace/views/ListView.tsx` so category filter pills wrap cleanly on narrow viewports, use native `aria-pressed` button states, honor global search and priority filters, and pass `onToggleTask` to `TaskCard`; verify with tests covering wrapping filter bars, quick-complete on cards, and empty search state.
- [x] 3.4 Upgrade `src/features/workspace/TaskCreateModal.tsx` with `useFocusTrap`, quick deadline presets (`Today`, `Tomorrow`, `End of day`), and optional `startDate` support; verify tests cover focus trap, Escape dismissal, focus restoration, and quick preset submission.
- [x] 3.5 Upgrade `src/features/workspace/TaskDetailModal.tsx` with `useFocusTrap`, human-readable timestamps (no raw seconds), and an inline **Add checkpoint note** composer persisted via preview state / live `onUpdateTask`; verify tests cover adding a checkpoint note, focus trapping, and inline edit/delete flows.

## 4. Calendar, Analytics & Team Space Alignment

- [x] 4.1 Align `src/features/workspace/views/CalendarView.tsx` and `src/features/workspace/views/AnalyticsView.tsx` with the light crisp surface tokens, wrapping toolbars, clearer task vs event visual distinction, and high-contrast progress bars/stat cards; verify `PlanningViews.test.tsx` passes with zero regressions.
- [x] 4.2 Align `src/features/teams/TeamSpaceView.tsx`, `MilestoneRoadmap.tsx`, `TeamTaskRow.tsx`, `CreateTeamModal.tsx`, `InviteMemberModal.tsx`, `TeamTaskCreateModal.tsx`, and `NotificationBell.tsx` with the light crisp tokens, wrapping filter controls, native button semantics, and clear Lead vs read-only task styling; verify `src/features/teams/*.test.ts(x)` tests pass.

## 5. Landing Page Revamp & Style Lab Refresh

- [x] 5.1 Update `src/features/landing/LandingPage.tsx`, `LandingHeader.tsx`, and `LandingHero.tsx` so clicking **Continue with Google** / **Sign In** triggers Firebase Google sign-in directly (removing the intermediate `NoticeModal` popup) while keeping **Live Preview** clearly beside it and showing calm dismissible error banners on failure; update `LandingHero.test.tsx` to verify direct sign-in invocation.
- [x] 5.2 Refresh `src/features/landing/LandingPreview.tsx`, `LandingUseCases.tsx`, `LandingBenefits.tsx`, and `LandingFooter.tsx` with the crisp light productivity visual system and updated light-rail dashboard mockup; update `LandingPreviewAndUseCases.test.tsx` to verify updated preview layout and navigation links.
- [x] 5.3 Refresh `src/features/style-lab/StyleLab.tsx` to showcase the new light surface swatches (`--canvas`, `--rail`, `--surface`, `--line`) alongside buttons, badges, inputs, and clickable task row/card previews across all three accent candidates (`Cobalt Blue`, `Deep Indigo`, `Forest Green`); verify `StyleLab.test.tsx` passes.

## 6. Final Verification & Branch Push

- [x] 6.1 Run `npm run typecheck`, `npm test`, and `npm run build` (and `npm run build:server` if server files were touched) and confirm all pass with zero errors or failing tests.
- [ ] 6.2 Visually verify the running app on `http://localhost:5173/` across Landing (`/`), Preview (`/preview`, `/preview/today`, `/preview/archived`, `/preview/calendar`, `/preview/analytics`), and Style Lab (`/style-lab`), including mobile width (`375px`) and desktop (`1440px`), checking clickability of search (`Cmd+K`), priority filter, Archived link, quick-complete on cards, and add-checkpoint in task details.
- [ ] 6.3 Commit and push all changes on the new branch `feat/ux-revamp` to `origin` without touching `main` or any existing feature branches.

## Workflow follow-up

- Review the finished revamp on `feat/ux-revamp` and archive `openspec/changes/ux-revamp` once approved.
