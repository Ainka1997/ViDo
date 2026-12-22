# Spec Delta

## ADDED Requirements

### Requirement: Direct Google sign-in entry point
The landing page SHALL display a prominent "Continue with Google" action button that initiates Firebase Google sign-in directly (without an intermediate placeholder modal), while keeping "Live Preview" clearly accessible beside it.

#### Scenario: User clicks Continue with Google
- **WHEN** the visitor clicks "Continue with Google" in the landing header or hero while signed out
- **THEN** the system launches the Google sign-in flow directly and navigates to `/workspace` upon success, or displays a calm dismissible error banner if sign-in fails or the emulator is offline.

#### Scenario: User clicks Live Preview
- **WHEN** the visitor clicks "Live Preview"
- **THEN** the system navigates directly to `/preview` without requiring authentication.

## REMOVED Requirements

### Requirement: Google sign-in button placeholder
**Reason**: Superseded by live Firebase Authentication (local Auth emulator and production); the intermediate Milestone 1 placeholder `NoticeModal` adds unnecessary click friction.
**Migration**: Clicking "Continue with Google" now triggers `signInWithGoogle()` directly; visitors who want to explore without signing in use the adjacent "Live Preview" button (`/preview`).

## MODIFIED Requirements

### Requirement: Public value proposition presentation
The landing page SHALL display an honest, light crisp product overview explaining ViDo's purpose as a universal, structured task manager with clean spacing, readable contrast, and no claims of unreleased features.

#### Scenario: User visits landing page
- **WHEN** an unauthenticated visitor navigates to the root path (`/`)
- **THEN** the system displays the crisp light hero headline, value proposition, direct sign-in CTA, and Live Preview action.

### Requirement: Realistic dashboard preview mockup
The landing page SHALL showcase a light crisp dashboard preview depicting the updated light-rail ViDo workspace layout with flat metric strip and clickable-looking sample task rows labeled as sample preview content.

#### Scenario: User inspects preview area
- **WHEN** the visitor scrolls to the preview section of the landing page
- **THEN** the system displays the updated light workspace sidebar, flat metric strip, and sample task list consistent with the live workspace design.

### Requirement: Navigation header and footer
The landing page SHALL provide a consistent light top navigation header with brand identity, clear section anchors, Live Preview and Sign In controls, and a clean bottom footer with navigation links.

#### Scenario: User interacts with landing navigation
- **WHEN** the visitor navigates using header or footer links
- **THEN** the system scrolls smoothly to designated sections or routes to `/preview`, `/workspace`, or `/style-lab`.
