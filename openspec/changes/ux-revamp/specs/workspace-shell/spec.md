# Spec Delta

## MODIFIED Requirements

### Requirement: Desktop sidebar navigation
The workspace shell SHALL provide a light, collapsible left navigation rail on desktop viewports (and an accessible slide-over drawer on viewports below `lg`) containing links to all personal views—Home, Tasks (All, Today, Upcoming, Needs Attention, Completed, Archived), Calendar, Analytics, Settings—and an integrated section for Teams & Shared Projects.

#### Scenario: Navigating between workspace views
- **WHEN** the user selects any personal or team navigation item in the sidebar, including Archived
- **THEN** the shell updates the active route and renders the corresponding view content with active navigation styling.

#### Scenario: Collapsing and opening responsive sidebar
- **WHEN** the user toggles collapse on desktop or opens the navigation drawer button on a narrow viewport
- **THEN** the sidebar collapses to a compact icon rail on desktop or opens as a dismissible overlay drawer on narrow viewports with Escape closing support.

#### Scenario: Accessing a team space from sidebar
- **WHEN** the user clicks on an accepted team name under the Teams section
- **THEN** the shell routes to that team's shared workspace view and highlights the active team navigation link.

### Requirement: Top bar controls and user placeholder
The workspace shell SHALL render a single-line light top utility bar containing live global task search (`Cmd+K` / `Ctrl+K`), a functional priority filter dropdown, an interactive team invitation notification bell, and user profile menu controls.

#### Scenario: Interacting with top bar controls
- **WHEN** the user focuses or enters text into the search input or activates the priority filter control
- **THEN** the system maintains visible focus indicators and applies the active search query or priority filter live without mutating persisted task data.

#### Scenario: Filtering tasks via global search
- **WHEN** the user presses `Cmd+K`/`Ctrl+K` or types into the top-bar search input
- **THEN** the workspace focuses search and filters visible tasks live by title, description, or category while showing a clear button to reset the query.

#### Scenario: Filtering tasks via priority dropdown
- **WHEN** the user opens the priority filter control and selects a priority level (`All`, `High`, `Medium`, `Low`, or `None`)
- **THEN** the workspace applies that priority filter to the active task views and displays the active selection clearly.

#### Scenario: Interacting with notification bell
- **WHEN** the user clicks the top-bar notification bell
- **THEN** the system toggles an accessible notification menu displaying pending team invitations with Accept and Reject actions.

#### Scenario: Navigating across workspace views
- **WHEN** the user navigates between workspace subroutes (/tasks, /today, /upcoming, /calendar, /analytics)
- **THEN** the top utility bar maintains a consistent, steady layout and does not render redundant or fluctuating view titles.

#### Scenario: Preview badge hygiene
- **WHEN** the user views the `/preview/*` workspace
- **THEN** only the persistent top demo preview banner with the left-aligned "Back to Landing Page" button announces preview mode without repeating duplicate demo badges in the sidebar header, top bar, avatar, or greeting header.

### Requirement: Home dashboard section limits
The Home dashboard view SHALL present a crisp light greeting header with a flat clickable 4-tile metric strip (replacing any heavy dark hero block) and constrain visible tasks per section to prevent cognitive overload while providing view-all links and item counts.

#### Scenario: Rendering Home sections with larger fixture counts
- **WHEN** the user views the Home dashboard
- **THEN** the system renders semantic `<button>` metric tiles with `aria-pressed` state and displays at most 5 tasks in Today, at most 3 tasks in Needs Attention, at most 3 tasks in Upcoming, and at most 3 tasks in Recently Completed, each displaying its total count and a "View all" link.

### Requirement: Task creation concept modal
The workspace shell SHALL provide an accessible, focus-trapped centered modal dialog for creating tasks with fields for title, description, optional start date, due date, due time, category, priority, and quick date/time presets.

#### Scenario: Opening and closing task creation modal
- **WHEN** the user clicks the "New Task" button or triggers the shortcut
- **THEN** the system opens an accessible centered modal that moves focus inside, traps Tab/Shift+Tab cycling, dismisses on Escape or Cancel, and restores focus to the trigger control.

#### Scenario: Selecting quick deadline presets
- **WHEN** the user clicks a quick preset such as "Today", "Tomorrow", or "End of day" inside the create task modal
- **THEN** the corresponding due date or time field updates immediately and validates cleanly.

### Requirement: Task detail concept modal
The workspace shell SHALL provide an accessible, focus-trapped centered modal dialog displaying comprehensive task information with human-readable timestamps, inline editing, deletion confirmation, and checkpoint note creation.

#### Scenario: Inspecting task details
- **WHEN** the user clicks on a task row or card
- **THEN** the system opens an accessible centered modal displaying the task's full attributes, scannable human-formatted timestamps, and its chronological checkpoint timeline, trapping focus until closed.

#### Scenario: Adding a checkpoint note on a personal task
- **WHEN** the user enters a progress note in the checkpoint composer inside the task detail modal and submits it
- **THEN** the system appends a timestamped checkpoint entry to the task's timeline and persists it in the active workspace mode (local state in preview, NestJS API in live mode).

## ADDED Requirements

### Requirement: Unified clickable task actions across rows and cards
Every task item rendered as either a horizontal `TaskRow` or a grid `TaskCard` SHALL expose a native one-click completion toggle button and keyboard-accessible quick actions without requiring the user to open the detail modal first.

#### Scenario: Quick-completing a task from a list view card
- **WHEN** the user clicks the completion toggle button on a `TaskCard` in Today, Upcoming, Needs Attention, or Completed views
- **THEN** the task toggles between active and completed state without triggering the detail modal.

#### Scenario: Accessing quick actions via keyboard focus
- **WHEN** the user tabs to or hovers over a task row or card
- **THEN** secondary actions remain reachable with visible focus indicators and explicit `aria-label` names.

### Requirement: Responsive filter bars and secondary planning views
The workspace shell SHALL keep category filter pills, Calendar controls, and Analytics stat cards wrapping cleanly and styled with the light crisp token system across desktop and mobile widths.

#### Scenario: Wrapping category filter pills on narrow viewports
- **WHEN** multiple custom categories are present in `ListView` on a narrow viewport
- **THEN** the category filter pills wrap onto multiple lines without horizontal clipping or overflow.
