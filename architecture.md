# RESQ Architecture and Product Decisions

**Status:** Working architecture baseline — four-app redesign
**Product:** RESQ — Emergency Response Coordination System (ERCS)  
**Audience:** Product, design, frontend, backend, QA, and hackathon reviewers

The product-definition and government-readiness research now lives in [`docs/product-research.md`](docs/product-research.md). This architecture file should be updated only after a research decision is approved.

## 1. Purpose

RESQ coordinates an emergency from the first SOS or field report through ambulance dispatch, hospital acceptance, arrival, and clinical handover. The system is not a collection of unrelated dashboards: every application is a role-specific view of the same emergency lifecycle.

This document is the source of truth for:

- application boundaries and responsibilities;
- the screens and capabilities each application must contain;
- the shared domain model and state machine;
- real-time behaviour and failure handling;
- UI principles and information hierarchy;
- MVP scope and decisions still requiring product confirmation.

## 1.1 Current product direction

We are fully redesigning four separate applications from scratch. We will research and decide one application at a time, and then decide every page inside that application before moving to the next one.

The four applications are:

1. **Common People application** — for citizens or bystanders requesting emergency help;
2. **Ambulance Driver application** — for ambulance drivers and field crew;
3. **Hospital application** — for hospital emergency staff;
4. **Admin application** — for central administrators coordinating the network.

For each application, we will decide every page before expanding the next application. Each page decision must include its layout, fields, buttons, states, permissions, and backend data needed.

### Page decision format

Use this format for every page we design:

| Item | Decision |
|---|---|
| Page purpose | The single job this page must help the user complete |
| Entry point | How the user reaches the page |
| Layout | Header, navigation, main content, side panel, footer |
| Inputs | Field name, type, required/optional, validation, placement |
| Actions | Button label, placement, enabled/disabled rules, confirmation |
| Data shown | Tables, cards, maps, timelines, badges, timestamps |
| States | Loading, empty, error, offline, stale, success, permission denied |
| Permissions | Roles allowed to view or change each section |
| Backend contract | API calls, events, and mutations needed |
| Acceptance criteria | What must be true for the page to be considered complete |

No page is considered final until its high-risk actions and failure states are defined.

## 2. Product thesis

In a time-critical emergency, the next safe action must be obvious, shared, and auditable. RESQ should therefore optimize for:

1. **Speed:** create an incident and communicate its location with as little typing as possible.
2. **Clarity:** always show the current status, owner, destination, ETA, and next action.
3. **Coordination:** citizens, crews, hospitals, and dispatch see the same canonical case state, with role-appropriate detail.
4. **Safety:** no automatic AI result or stale capacity value should silently become a clinical decision.
5. **Continuity:** poor connectivity must not erase a report, status update, or handover record.

## 3. Actors and application boundaries

| Actor | Application | Primary job | Must not do |
|---|---|---|---|
| Citizen / bystander | `citizen-mobile/` | Request help, share location, follow progress, use first-aid guidance | See private clinical or operational data |
| Ambulance crew / paramedic | `ambulance-mobile/` | Accept and manage the incident, capture patient information, transmit location, prepare handover | Override hospital/admin permissions without an auditable action |
| Hospital ER staff | `hospital/` | Receive admission requests, report capacity, prepare for arrival, complete handover | See unrelated hospitals' cases or change central fleet state |
| Admin operator | `admin/` | Monitor the network, intervene in exceptions, manage facilities/users/fleet, audit cases | Treat an AI suggestion as a final clinical decision |

The backend is shared by all four applications. Frontends remain stateless; authentication, authorization, case state, and event ordering belong to the backend.

## 4. End-to-end emergency lifecycle

```text
SOS / crew report
        ↓
CREATED
        ↓ assessment (optional)
SEARCHING_HOSPITAL → ACCEPTANCE_PENDING
        ↓ hospital accepts
HOSPITAL_CONFIRMED
        ↓ crew starts transport
TRANSPORTING
        ↓ crew marks arrival
ARRIVED
        ↓ hospital confirms clinical handover
HANDOVER_COMPLETED
```

Exception paths:

- `ESCALATION_REQUIRED`: no suitable hospital, timeout, safety issue, or manual dispatch intervention.
- `CANCELLED`: duplicate, false alarm, patient refusal, or other authorized cancellation.
- A hospital can decline or time out a request; matching then continues with the next candidate.

The backend owns and validates transitions. Clients may request a transition but never directly mutate the case status.

## 5. Application requirements

### 5.1 Citizen mobile / PWA

**Goal:** get help moving in under one minute and keep the caller informed without exposing sensitive data.

Required screens:

1. **Home / SOS**
   - prominent emergency action;
   - emergency type selection with a safe default;
   - automatic GPS capture with manual map pin fallback;
   - minimal patient/context fields: conscious, breathing, age group, notes;
   - confirmation step that prevents accidental duplicate SOS;
   - emergency helpline shortcuts.
2. **Request submitted**
   - public tracking ID;
   - current status and clear next instruction;
   - location-sharing state and last update time.
3. **Live tracking**
   - timeline: request received, ambulance assigned, hospital confirmed, arriving, handover;
   - ambulance ETA/location only when available and safe to disclose;
   - hospital name and contact when confirmed;
   - refresh/retry/offline state.
4. **First aid**
   - offline, short, protocol-reviewed cards;
   - emergency disclaimer and call-to-action to contact emergency services.
5. **Authentication / history** (MVP-lite)
   - optional account for status history;
   - do not make account creation a prerequisite for SOS.

UI direction: one primary action per screen, large touch targets, high contrast, plain language, visible loading/error states, and no dense tables.

### 5.2 Ambulance crew mobile / PWA

**Goal:** provide the crew with a task-focused incident workspace that works while moving and under unreliable connectivity.

Required screens:

1. **Sign-in and crew/unit identity**
   - show assigned ambulance and verification state;
   - make connection/GPS permission state visible.
2. **Duty / incident queue**
   - available, en route, busy, and out-of-service state;
   - assigned incidents sorted by urgency and recency;
   - unread dispatch notification.
3. **Incident detail**
   - scene map and navigation handoff;
   - patient snapshot and structured assessment;
   - incident notes, images, and voice note capture;
   - status actions constrained by the lifecycle state machine;
   - hospital destination, acceptance deadline, and ETA.
4. **Hospital matching / destination**
   - recommended hospitals ranked by distance/ETA, capability, and reported availability;
   - explain why a hospital is recommended;
   - allow authorized crew/admin override with reason.
5. **Live transport**
   - current route/location sharing state;
   - one-tap `ARRIVED` action;
   - escalation action that remains accessible.
6. **SBAR handover**
   - Situation, Background, Assessment, Recommendation fields;
   - AI transcription/extraction as editable suggestions with provenance;
   - review/confirm step before sending;
   - confirmation receipt after hospital acceptance.

UI direction: large controls usable with one hand, persistent emergency status bar, no hidden critical actions, and offline queueing for location/status/media metadata.

### 5.3 Hospital ER web portal

**Goal:** let hospital staff make a fast, informed acceptance decision and prepare the receiving team.

Required screens:

1. **Hospital dashboard**
   - pending admission requests with countdown/deadline;
   - inbound/en-route cases;
   - current capacity and accepting-patient state;
   - connection and last synchronization indicator.
2. **Admission request detail**
   - incident type, location, patient snapshot, risk indicators, ETA;
   - capability/capacity fit;
   - accept, decline, and decline reason;
   - escalation/contact dispatch action.
3. **Cases**
   - filters for inbound, at hospital, handover completed, and date;
   - case detail with timeline, ambulance/crew, attachments, and handover.
4. **Hospital profile and capacity**
   - emergency intake status;
   - ICU/department availability;
   - registered capabilities and contact details;
   - clear `last updated` timestamp.
5. **Handover confirmation**
   - review SBAR package and source/provenance labels;
   - confirm receipt or flag missing information;
   - immutable audit timestamp and accepting staff identity.

UI direction: desktop-first command workspace, urgency sorted above history, tables for scanning, detail drawers/pages for decisions, and explicit stale-data labels.

### 5.4 Admin application

**Goal:** provide network-level awareness and safe intervention when automation or a participant cannot complete the workflow.

The initial navigation should be intentionally small:

`Overview` · `Emergencies` · `Ambulances` · `Hospitals` · `Users` · `Audit` · `Settings`

Required screens:

1. **Command dashboard**
   - active emergencies by lifecycle state;
   - map/list of ambulance units and hospital capacity;
   - unassigned, overdue, escalated, and disconnected cases;
   - operational metrics with time window and data freshness.
2. **Emergency command view**
   - complete case timeline and audit history;
   - assignment, hospital requests, responses, location, and handover;
   - manual re-match, override, escalation, and cancellation with reason;
   - role-aware access to private patient data.
3. **Hospital network**
   - directory, map, capability, capacity, online/stale status;
   - registration approval/rejection with reason;
   - hospital detail and request history.
4. **Ambulance fleet**
   - fleet map/list, operational state, verification state, last GPS update;
   - assignment and crew association;
   - out-of-service controls.
5. **Users and roles**
   - staff/crew account management;
   - activation, role, hospital/unit association;
   - audit-friendly permission boundaries.
6. **Settings / audit**
   - matching timeout/radius and notification settings;
   - system health, integration status, and action log.

UI direction: information-dense but calm; red/orange reserved for actionable risk, not decoration; every manual override must show actor, reason, timestamp, and before/after state.

#### Admin page-design order

We will decide these pages in this order:

1. **Sign in** — authentication, system identity, and failed-login states.
2. **Admin Overview** — live operational summary and the next urgent action.
3. **Emergency Queue** — searchable/filterable list of all active cases.
4. **Emergency Command Detail** — the full case workspace and operator actions.
5. **Ambulance Fleet** — fleet status, location freshness, and assignment.
6. **Hospital Network** — facility status, capabilities, and capacity freshness.
7. **Users and Access** — staff, crew, roles, activation, and associations.
8. **Audit Log** — immutable history of important actions and state changes.
9. **Settings and System Health** — matching rules, integrations, and service status.

#### Admin layout baseline

- **Left navigation:** product name, primary pages, active-page indicator, and collapse option.
- **Top bar:** page title, global search, connection status, notifications, operator identity, and sign-out.
- **Main content:** page-specific workspace with a consistent maximum width and responsive overflow handling.
- **Right-side detail panel:** use for quick inspection only; full emergency decisions belong on the Emergency Command Detail page.
- **Global emergency indicator:** persistent count for unassigned, overdue, escalated, and disconnected cases.
- **Action hierarchy:** one primary action per page, secondary actions grouped nearby, destructive actions separated and confirmed.

#### Admin interaction rules

- Filters stay visible on operational list pages; do not hide critical filters in a menu.
- Tables must show status, owner, location/organization, last update, and the next action.
- Every status badge has text and a tooltip/detail explanation; color is never the only signal.
- Any manual override opens a confirmation form requiring a reason before submission.
- After a mutation, show the updated server result and audit reference, not only a success toast.
- If data is stale or disconnected, disable actions that could make an unsafe decision and explain why.

## 6. Shared backend architecture

### 6.1 Services

The existing FastAPI application is the single coordination backend:

- **REST API:** authentication, CRUD, workflows, uploads, health checks;
- **Socket.IO:** scoped real-time notifications and synchronization;
- **PostgreSQL + SQLAlchemy async:** source of truth for users, hospitals, ambulances, emergencies, requests, and history;
- **Matching service:** candidate search and ranking by capability, availability, distance, and response deadline;
- **AI integration:** transcription and SBAR extraction; non-blocking and persisted as reviewable artifacts;
- **Cache:** short-lived read optimization only; never the authoritative case state;
- **Object/media storage:** signed uploads for patient media and audio, with metadata stored against the emergency.

### 6.2 Core entities

| Entity | Responsibility |
|---|---|
| `User` | identity, role, active state, optional hospital/ambulance association |
| `Hospital` | verified facility, location, capabilities, reported availability |
| `Ambulance` | vehicle identity, verification, operational state, latest telemetry |
| `Emergency` | canonical incident, patient snapshot, location, assignments, lifecycle, AI artifacts |
| `HospitalRequest` | one admission request to one hospital, deadline, response, reason |
| `EmergencyHistory` | append-only status/action audit trail |

Patient details and media are sensitive. API responses must be role-scoped and public tracking endpoints must expose only a non-PII subset.

### 6.3 API and event rules

- REST commands return the canonical updated resource or a clear conflict/error.
- Every mutation has an idempotency strategy for retry-safe mobile use.
- Socket events are notifications, not the only source of truth; clients refetch after reconnect or unknown event order.
- Events include event ID, emergency ID, occurred-at timestamp, actor, and new state where relevant.
- Room access is JWT-validated and role-scoped: `admin`, `hospital:{id}`, `ambulance:{id}`, `emergency:{id}`.
- Hospital acceptance uses a database transaction/lock so two hospitals cannot both become the confirmed destination.
- Capacity and GPS values include freshness timestamps; stale values are never shown as current.

## 7. UI system

### 7.1 Initial visual direction

The first visual direction for the Admin application is a clean government-operations interface using:

- **Primary palette:** black, white, and controlled green accents;
- **Background:** mostly white or very light neutral surfaces for clarity;
- **Text:** black/dark charcoal for high readability;
- **Green:** success, active, verified, available, and safe operational states;
- **Red/amber:** reserved for emergency risk, failure, overdue, or escalation—not general decoration;
- **Cards and tables:** clean borders, subtle radius, strong spacing, and clear hierarchy;
- **Typography:** simple, professional, and readable at long operator-workstation sessions.

The visual language should feel trustworthy, calm, official, and modern rather than flashy. Animation should help the operator notice change without distracting from emergency work.

### 7.2 Animation rules

Use purposeful, short animations only:

- new emergency: subtle row highlight and alert indicator;
- status change: smooth badge/state transition;
- live location: gentle map marker movement;
- loading: skeletons or compact progress indicators;
- panel/modal: quick fade or slide transition;
- success: brief confirmation state;
- critical alert: controlled pulse, never an uncontrolled flashing screen.

Respect reduced-motion preferences. No animation may be the only way to communicate an emergency, status, or failure.

### 7.3 Admin user-management structure

The Admin application must show users in separate role-based tabs backed by the database:

1. **Common People** — citizen accounts and public-user records where applicable;
2. **Ambulance Drivers** — driver/crew accounts, assigned ambulance, verification, and operational status;
3. **Hospitals** — hospital staff accounts, hospital association, facility approval, and status;
4. **Admins** — administrator accounts created and managed by an authorized admin.

Each tab should have its own table columns, filters, empty state, and actions because the information and permissions differ by role. The Admins tab must be protected with stronger permissions and should not allow an admin to silently create or change another administrator without an audit record.

Shared user-management capabilities:

- search and filter;
- role/status badges;
- active/inactive state;
- created date and last activity;
- view profile/details;
- activate, suspend, or deactivate with confirmation and reason;
- role or organization association where permitted;
- audit history;
- pagination and loading/empty/error states.

The database remains the source of truth. The UI must not use hard-coded user lists. Every role tab should show when the data was last refreshed and whether the current operator has permission to change it.

### Information hierarchy

Every operational screen should answer, in this order:

1. What is happening now?
2. Is anyone waiting on me?
3. What is the next safe action?
4. What evidence or detail supports that action?
5. What happened previously?

### Required shared states

Every app must implement loading, empty, error, retry, permission-denied, offline, reconnecting, and stale-data states. Real-time toasts are supplementary; critical changes must also appear in the relevant list/detail view.

### Accessibility and safety

- WCAG-minded contrast and keyboard navigation for web apps;
- labels and status text must not rely on color alone;
- minimum touch target of approximately 44×44 CSS pixels;
- confirm destructive/high-impact actions;
- preserve user input when network calls fail;
- never present AI output without a visible review/provenance treatment.

## 8. Reliability and security decisions

- JWT authentication with role-based authorization; account association is checked server-side.
- Use UTC timestamps in storage and convert only at the presentation layer.
- Rate-limit public SOS and tracking endpoints; protect against duplicate submissions.
- Log every manual override, hospital decision, status transition, and handover confirmation.
- Do not log raw patient media, credentials, or unnecessary PII.
- Location sharing must be explicit, visible, and stoppable where the workflow permits.
- Mobile writes should use an outbox/retry queue with deduplication keys.
- On reconnect, refetch the emergency and reconcile local queued actions against the canonical status.
- AI outages must not block dispatch, hospital acceptance, transport, or handover.

## 9. MVP implementation order

### Phase 0 — Four-application research and design

1. Confirm the four application roles and boundaries.
2. Research the Common People application page by page.
3. Research the Ambulance Driver application page by page.
4. Research the Hospital application page by page.
5. Research the Admin application page by page.
6. Define each page using the page decision format above.
7. Define shared components: shell, table, filters, status badge, modal, timeline, map, toast, and empty/error states.
8. Confirm the shared API/event and legal/safety contract.
9. Build only after the research and page decisions are approved.

### Phase 1 — safe core flow

1. Auth and role boundaries.
2. Citizen SOS with GPS and public tracking.
3. Admin emergency queue.
4. Ambulance assignment and status transitions.
5. Hospital request, accept/decline, and confirmed destination.
6. Socket updates plus reconnect/refetch behaviour.

### Phase 2 — operational completeness

1. Hospital capacity/profile management.
2. Admin fleet, hospital, user, and registration management.
3. Ambulance live location and ETA.
4. Arrival and structured SBAR handover.
5. Audit history, escalation, timeout, and duplicate handling.

### Phase 3 — intelligence and polish

1. Speech transcription and editable SBAR extraction.
2. Patient image/media attachments.
3. Matching explanations and better ETA/routing.
4. Offline-first mobile outbox and richer first-aid content.
5. Analytics, reliability dashboards, and accessibility hardening.

## 10. Decisions to confirm before expanding the build

1. **Citizen app naming:** standardize on `citizen-mobile/` or rename it to `citizen/`; update README, Docker Compose, and docs together.
2. **Citizen authentication:** keep SOS anonymous by default, with optional account/history, or require login.
3. **Location/maps:** choose the map/routing provider and whether the first release uses map tiles, an external navigation handoff, or both.
4. **Clinical scope:** confirm the minimum patient fields and which first-aid protocols are medically approved.
5. **Capacity model:** define the exact departments/resources to report beyond the current flexible JSON availability object.
6. **Data retention:** define retention and deletion rules for patient data, audio, images, and audit logs.
7. **Notification channels:** confirm push, SMS, phone, or only in-app/web notifications for the hackathon MVP.

## 11. Repository alignment notes

The current repository already has the right high-level split and a backend state model that supports this architecture. Before feature expansion, keep these documents synchronized:

- this file: product and architecture decisions;
- `README.md`: setup, current implementation, and links;
- `docs/commands.md`: runnable developer commands;
- backend OpenAPI/tests: executable API contract;
- each app's local README: role-specific UX and run instructions.

If a feature cannot be mapped to an actor, lifecycle state, backend command/event, and user-visible failure state, it is not ready to be added to the product backlog.
