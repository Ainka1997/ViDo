<div align="center">

# ViDo

### See the work. Share the progress. Deliver together.

A modern task-management workspace built for focused individuals and transparent teams.

[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![NestJS](https://img.shields.io/badge/NestJS_11-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma_6-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_v4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=for-the-badge&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Vitest](https://img.shields.io/badge/Vitest-729B1B?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)

</div>

---

## 💡 What is ViDo?

ViDo is a **task-management workspace** designed to make work progress visible and verifiable without noise.

Instead of relying on constant status meetings or ambiguous binary to-do lists, ViDo tracks **incremental checkpoints** and **timestamped progress**. It is built on the philosophy that tracking *what was done, when, and by whom* is fundamentally more valuable than simply knowing *if* a task is completed.

### Why ViDo?

- **Clarity over complexity**: A calm, focused interface that highlights what matters now.
- **Progress visibility**: Update status continuously (e.g., 20%, 45%, 75%) rather than waiting for final completion.
- **Accountability**: Lightweight checkpoint history that proves work without the burden of micro-reporting.
- **Deadline awareness**: Unified views for what is due Today, Upcoming, or Needs Attention.
- **Planning and analytics**: A planning calendar and completion analytics with editable weekly/monthly targets.
- **Zero-friction local testing**: Full workspace behavior on the local Firebase emulator suite with no real credentials required.

> **MVP Status**: The application includes a fully functional public landing page, a shareable preview demo (`/preview`), live Firebase emulator authentication with per-user calendar/planning data, collaborative team workspaces, and a complete task/checkpoint lifecycle.

---

## 👥 Who ViDo is For

<table>
<tr>
<td width="50%" valign="top">

### 🧑‍💻 Individual Contributors

- Keep focused priorities in one place
- Update progress incrementally as work advances
- Never miss deadlines with timeline-based views
- Track completion trends with weekly/monthly analytics
- Build a verifiable record of work

</td>
<td width="50%" valign="top">

### 👔 Team Leaders & Managers

- Organize focused workspaces
- Clear assignment and ownership
- Follow progress and checkpoint updates
- Flag late deliveries automatically
- Coordinated history without redundant meetings

</td>
</tr>
</table>

---

## 🗺️ Application Routes

| Route | Description |
|---|---|
| `/` | Public landing page with preview, design principles, and sign-in flow. |
| `/workspace/*` | Authenticated workspace (Firebase Auth emulator `:9099`, `demo-vido` project) backed by the NestJS user API on `:3001`. |
| `/preview/*` | Full guest demo with deterministic sample data and browser-local planning state. |
| `/preview\|workspace/tasks` | Filterable task management view for active responsibilities. |
| `/preview\|workspace/today`, `/upcoming`, `/needs-attention`, `/completed` | Section-specific task lists derived from shared filters. |
| `/preview\|workspace/archived` | Archived tasks view (currently hidden from sidebar navigation while parked; route and backend support remain intact). |
| `/preview\|workspace/calendar` | Weekly/monthly planning calendar combining ViDo tasks and calendar events. |
| `/preview\|workspace/analytics` | Completion analytics with editable weekly/monthly targets and cumulative progress. |
| `/preview\|workspace/team/:teamId` | Shared team workspace with deliverables workbench, dedicated Milestones tab, lead-only Settings tab (with Delete Team), and collaborative task logs. |
| `/workspace/team/:teamId` | Authenticated team workspace with lead permissions, member assignments, team switching, and checkpoint log history. |
| `/style-lab` | Interactive theme sandbox for `Chartreuse Sage`, `Periwinkle Lavender`, and `Apricot Meadow` palettes (persisted in `localStorage`). |

---

## ✨ Core Features

### 🔐 Authentication & Session Management
- **Google sign-in (emulator)**: Popup-based sign-in powered by Firebase Authentication against the local Auth emulator.
- **No real credentials required**: The default `demo-vido` project and emulator suite run entirely on your machine.
- **Per-user data**: Tasks, calendar events, custom categories, and weekly/monthly targets are stored by the NestJS backend (Prisma, scoped to the signed-in user) through the `/api/user/*` endpoints.
- **Zero-barrier demo**: `/preview/*` is fully interactive without an account.

### 👥 Team Workspaces & Shared Coordination
- **Dedicated Team Space Workbench**: Visually separated from personal tasks with a compact single-row team header (`Team Name`, role badge, inline **Switch team** dropdown, member avatars, **Invite Member**, and **Create Task**).
- **Focused Section Tabs**:
  - **Team Tasks & Deliverables** (default): Full-bleed split view with assignee filter (`All` / `Assigned to Me`), search, clean deliverable rows (no percentage bars), and a live `TeamTaskInspectorPane` with the same checkpoint log timeline as personal tasks.
  - **Milestones**: Separate on-demand roadmap tab (`Completed`, `Active Phase`, `Upcoming`). Clicking any phase jumps back to Deliverables filtered to that milestone.
  - **Settings** (Team Lead only): Team overview details and a **Danger Zone** with confirmed **Delete Team** (`DELETE /api/teams/:id`, cascading members, invitations, milestones, tasks, and checkpoints).
- **Names-Only Assignment & Permissions**: Team Leads assign deliverables using member display names (emails kept internal). Assignees and Team Leads can mark deliverables complete (with confirmation + Undo) and log notes; non-assigned teammates have read-only access.
- **Email-Based Invitations & Notification Bell**: Real-time top utility bar alert (`🔔`) with one-click **Accept** and **Reject** actions.

### ✅ Task Lifecycle, Checkpoints & Recovery
- **Standalone manual checkpoint logs**: Add progress notes anytime independently of changing a task's status (`PATCH /api/user/tasks/:id` accepts checkpoint-only updates without touching `state` or `completedAt`).
- **Newest-first timeline**: Checkpoint logs render newest entry at the top with an open-ended fading stem rising upward (signaling future updates), open rings for middle entries, and a closed solid dot at the bottom marking the task's origin—with the **Log Note** composer directly above.
- **Safe completion & recovery**:
  - Marking any personal or team task complete opens a **confirmation modal** first.
  - After completion, a **6-second Undo toast** reverts the task back to active cleanly (restoring the previous checkpoints on personal tasks).
  - Permanently deleted personal tasks use a **10-second soft-delete recovery window** (`UNDO_WINDOW_MS = 10_000`) enforced atomically in the backend.
- **Unified Date & Time Pickers**: Custom editorial `DatePicker` and `TimePicker` (248px dial, presets, `±1m` nudges, AM/PM toggle) used consistently across every task, event, and milestone form.
- **Archived Tasks (Parked / Hidden for Now)**:
  - *Idea*: Archived tasks are responsibilities tucked away from daily lists, calendar, and analytics *without* deleting them—keeping their notes and history for later reference.
  - *Current status*: The **Archived** sidebar link is currently hidden so navigation stays focused while there is no Archive/Unarchive button in the UI. The `/archived` route, sample fixtures, and backend `state: 'archived'` support remain intact so the feature can be brought back cleanly by adding an Archive/Unarchive control and syncing `state: 'archived'` with `isArchived`.

### 🗓️ Planning Calendar
- Unified **weekly** and **monthly** layouts showing ViDo tasks and calendar commitments together.
- Create and manage planning calendar events alongside tasks in weekly and monthly views.
- **Task ↔ event flows**: add a task to the calendar as a linked event, import an event as a task, or create/remove manual events.
- Live events are stored by the NestJS backend (`/api/user/calendar-events`); preview events are stored in `localStorage`.

### 📊 Completion Analytics
- Weekly completion percentage and progress against a user-set weekly target.
- Monthly goal tracking with cumulative totals contributed by each week.
- Editable targets persisted per user by the NestJS backend (live, `/api/user/planning-targets`) or in `localStorage` (preview), with progress bars and roll-up charts.

### 🎨 Momentum Sunlit Design System
- Inspired by calm, sunlit productivity aesthetics: ivory-sage canvas (`#f7f8f2`), pure white `245px` left sidebar and rounded cards (`#ffffff`), warm-olive hairlines (`#e7e9df`), forest-charcoal ink (`#242b20`), matcha progress hero card with conic-gradient ring (`#dff2b1`), and soft lavender focus card (`#efedf9`).
- Single-row `72px` topbar with breadcrumb, expandable search (`/` or `⌘K`), priority filter, notification bell, and signature primary CTA.
- Three persistent, theme-reactive palettes in both **Settings → Appearance & Themes** and `/style-lab`: **Chartreuse Sage** (default `#cef66c`), **Periwinkle Lavender** (`#d8d4fb`), and **Apricot Meadow** (`#ffd9a0`). Saved to `localStorage` (`vido_accent`) and restored before first paint in `src/main.tsx`.

---

## ⚡ Quick Start for Developers

### Prerequisites

- **Node.js 18+** (Node 20+ LTS recommended)
- **npm** (comes with Node)
- **Java 11+** (required by the Firebase Emulator Suite) — verify with `java -version`
- **Firebase CLI** (recommended): `npm install -g firebase-tools`

### Installation & Running Locally

1. **Clone the repository:**
   ```bash
   git clone https://github.com/vicharanashala/ViDo.git
   cd ViDo
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the local development environment:**
   - **Full Stack (Frontend + NestJS Backend API)**:
     ```bash
     npm run dev:all
     ```
     *(Runs Vite on `http://localhost:5173` and NestJS on `http://localhost:3001` with SQLite `dev.db`)*
   - **Frontend only**:
     ```bash
     npm run dev
     ```
     *(Runs Vite; in frontend-only mode team data can use the mock repository/dev bridge, and Firebase emulators may be auto-started when available.)*

4. **(Optional) Start the full emulator suite manually in a separate terminal:**
   ```bash
   npm run emu
   ```

5. **Open the app:**
   Navigate to [http://localhost:5173](http://localhost:5173).

> [!TIP]
> When you run `npm run dev` or `npm run dev:all`, Vite will attempt to start missing Firebase emulators when Java and the Firebase CLI are available.

---

## 🔐 Firebase Emulator Setup

ViDo is configured for **zero-friction local testing**. No Google Cloud account, credit card, or live Firebase credentials are required.

- **Auth emulator**: `127.0.0.1:9099`
- **Firestore emulator**: `127.0.0.1:8080` (still started with the suite; user data now lives in the NestJS backend, not Firestore)
- **Emulator UI**: `127.0.0.1:4000` (when running `npm run emu` / `npm run emulators`)
- **Project ID**: `demo-vido`

Configuration lives in [`.env.example`](./.env.example), [`firebase.json`](./firebase.json), [`firestore.rules`](./firestore.rules), and [`firestore.indexes.json`](./firestore.indexes.json).

### Interactive Sign-In Flow

1. Open `http://localhost:5173`.
2. Click **Continue with Google** / **Sign In to Dashboard**.
3. Choose any mock account in the Firebase Auth emulator popup.
4. You are taken to `/workspace` with a per-user workspace.
5. Use **Calendar** to add/import events and manage planning items; use **Analytics** to adjust weekly/monthly targets.
6. Click **Sign Out** to return to the landing page.

---

## 👥 Collaborative Team Spaces & Multi-Backend Architecture

ViDo supports multiple backend modes designed for zero-friction local testing as well as production scalability:

### 1. Dedicated NestJS Backend with Prisma ORM & SSE (Recommended Local API)
For full-stack developers who want a dedicated TypeScript API without any cloud dependency:
- **Zero Cloud Setup**: Uses Prisma ORM with a local SQLite database (`server/prisma/dev.db`).
- **Concurrent Startup**: Run `npm run dev:all` to launch the Vite frontend (:5173) and NestJS backend (:3001) together.
- **Real-Time Push**: Server-Sent Events (SSE) broadcast team invitations and task updates in real-time across tabs and windows.
- **Firebase AuthGuard**: Verifies Firebase ID tokens from both the local Firebase Emulator (`127.0.0.1:9099`) and live Firebase.
- **Production Switching**: Seamlessly switches from SQLite to PostgreSQL by configuring `DATABASE_URL` in production.

### 2. Offline Mock Repository & Vite Sync Bridge (Frontend-Only)
When running frontend-only without the NestJS backend:
- **Zero Configuration**: Uses `MockTeamRepository` with the Vite dev server SSE sync bridge.
- **Preloaded Personas & Data**: Test immediately with preconfigured teams, phased milestones, and simulated invitations.

### 3. Optional Production Supabase Integration
For teams preferring a managed PostgreSQL BaaS:
1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`.
3. Restart Vite (`npm run dev`). ViDo's `getTeamRepository()` auto-detects credentials and connects to Supabase PostgreSQL and Realtime channels.

---

## 🧪 Verification & Scripts

| Command | Description |
|---|---|
| `npm run dev:all` | Starts Vite frontend (:5173) and NestJS backend (:3001) concurrently. |
| `npm run dev` | Starts the Vite dev server (and attempts to auto-start missing Firebase emulators when available). |
| `npm run dev:server` | Starts the NestJS backend with live reload (`ts-node-dev`). |
| `npm run build:server` | Compiles the NestJS backend into `server/dist/`. |
| `npm test` | Runs the Vitest suite. |
| `npm run test:watch` | Runs Vitest in interactive watch mode. |
| `npm run typecheck` | Validates TypeScript types across the frontend (`tsc -b --noEmit`). |
| `npm run build` | Compiles an optimized production frontend build into `dist/`. |
| `npm run preview` | Locally previews the compiled production build from `dist/`. |
| `npm run emulators` / `npm run emu` | Starts the Firebase emulator suite for `demo-vido` (Auth + Firestore + UI). |
| `npm run emu:export` | Exports emulator data to `./firebase-export-local`. |
| `npm run emu:import` | Starts emulators importing/exporting local data. |

### Mandatory Pre-Commit Check

```bash
npm run typecheck && npm test && npm run build
```

---

## 🗂️ Architecture & Code Organization

ViDo follows a **feature-driven, modular frontend architecture**. For the complete directory tree and placement rules, see **[FOLDER_STRUCTURE.md](./FOLDER_STRUCTURE.md)**.

### Key Boundaries

- **UI Primitives (`src/components/ui/`)**: Reusable, accessible, domain-agnostic components (`Button`, `Card`, `Badge`, `Input`, `NoticeModal`). They never import domain models.
- **Feature Slices (`src/features/`)**: Vertical slices for `landing/`, `auth/`, `workspace/`, `teams/`, and `style-lab/`.
- **Data & Pure Logic (`src/data/`)**: Types, deterministic fixtures, filters, calendar helpers, and analytics calculations.
- **Client Persistence (`src/lib/`)**: Auth request headers and the user API stores for tasks, calendar events, categories, and planning targets.
- **Backend Service (`server/`)**: NestJS controllers, services, DTOs, and Prisma schemas for team and per-user data APIs.
- **Colocated Tests**: Tests live alongside the code they verify.

---

## 🎨 Design System & Theme Tokens

ViDo uses Tailwind CSS v4 with semantic CSS custom properties:

| Token | CSS Variable | Purpose |
|---|---|---|
| Canvas | `var(--canvas)` | Main application background. |
| Surface | `var(--surface)` | Card, panel, and modal containers. |
| Ink | `var(--ink)` | Primary headings and text. |
| Muted | `var(--muted)` | Secondary labels and metadata. |
| Faint | `var(--faint)` | Placeholder/disabled states. |
| Line | `var(--line)` | Borders and dividers. |
| Accent | `var(--accent)` | Primary brand/active states. |
| Accent Soft | `var(--accent-soft)` | Subdued tints and badges. |

> Explore accent palettes interactively at `/style-lab`.

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend Framework** | [React 19](https://react.dev/) | Declarative, component-based user interface. |
| **Backend Framework** | [NestJS 11](https://nestjs.com/) | Dedicated TypeScript backend service (`server/`). |
| **ORM & Database** | [Prisma 6](https://www.prisma.io/) + [SQLite](https://www.sqlite.org/) | Local database (`dev.db`) with PostgreSQL production compatibility. |
| **Real-Time Push** | Server-Sent Events (SSE) | Push delivery for team invites and notification/task updates. |
| **Auth** | [Firebase 13](https://firebase.google.com/) | Google sign-in through Firebase Authentication (local emulator by default). |
| **Bundler & Tooling** | [Vite 6](https://vite.dev/) | Fast HMR dev server and optimized builds. |
| **Language** | [TypeScript 5.7](https://www.typescriptlang.org/) | Strict compile-time safety and self-documenting models. |
| **Styling** | [Tailwind CSS v4](https://tailwindcss.com/) | Utility-first styling with semantic CSS variables. |
| **Routing** | [React Router 7](https://reactrouter.com/) | Declarative client-side routing with nested layouts. |
| **Icons** | [Lucide React](https://lucide.dev/) | Clean, accessible iconography. |
| **Testing** | [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/) | Rapid DOM/unit/integration tests in Happy DOM. |

---

## 🤝 Contributing Guidelines

Please review **[CONTRIBUTING.md](./CONTRIBUTING.md)** for the full workflow and PR checklist.

1. **Bug fixes**: search existing issues or open one with reproduction steps.
2. **UI redesigns/features**: start a discussion first to align on scope and design.
3. **Branch, implement, and verify**:
   ```bash
   npm run typecheck && npm test && npm run build
   ```
4. **Open a PR** with issue/discussion links and before/after evidence for UI changes.

---

## 💡 Core Principles

```text
Clarity over complexity          History over guesswork
Privacy by default               Collaboration without noise
Trustworthy foundations          AI that drives useful action
```

---

<div align="center">

**ViDo** · Progress made visible  
Built with precision for focused execution.

</div>
