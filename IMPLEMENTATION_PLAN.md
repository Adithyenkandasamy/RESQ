# RESQ Implementation Plan

**Project:** RESQ Emergency Response Coordination System  
**Status:** Product and design planning baseline — UI/UX design system approved  
**Current stage:** UI/UX system approved; page-by-page wireframe & behavior sign-off next  
**Implementation status:** Do not build new UI changes until the relevant page decision is approved

## 1. Purpose

This document is the working source of truth for redesigning RESQ from scratch. It records the product structure, application responsibilities, page plan, UI direction, security decisions, data ownership, and implementation order agreed during planning.

We will not jump directly into code. For each application, we will first decide:

- which pages are required;
- what information appears on each page;
- which inputs are needed and where they are placed;
- which buttons/actions are available;
- who can view or change each item;
- what happens during loading, failure, offline mode, or stale data;
- what legal, medical, privacy, and government requirements apply.

Only after a page is agreed will it move to wireframing and implementation.

## 2. Product structure

RESQ has four separate applications connected to one shared backend:

1. **Common People application** — citizens or bystanders request emergency help.
2. **Ambulance Driver application** — ambulance drivers and field crew receive and manage cases.
3. **Hospital application** — hospital staff receive incoming patients and complete handover.
4. **Admin application** — authorized administrators coordinate the full emergency network.

The backend is the source of truth for identity, permissions, emergency status, ambulance assignment, hospital requests, audit events, and real-time coordination.

## 3. Core emergency lifecycle

```text
Citizen or crew reports emergency
        ↓
Emergency created
        ↓
Ambulance assigned / driver accepts
        ↓
Hospital matching and acceptance
        ↓
Ambulance transporting
        ↓
Arrived at scene / hospital
        ↓
Clinical handover completed
        ↓
Case closed and retained in history
```

Possible exception states:

- pending verification;
- hospital acceptance pending;
- escalated;
- cancelled with reason;
- duplicate or suspicious request;
- offline or GPS-stale;
- failed handover;
- system outage/manual fallback.

The backend validates all emergency state transitions. A frontend can request a change but cannot directly force an invalid state.

## 4. Design process

### Step 1 — Research

Research the real-world workflow, users, government responsibilities, privacy, medical safety, accessibility, and operational constraints.

### Step 2 — Page conversation

Discuss one page conversationally and decide its layout, content, controls, permissions, and failure states.

### Step 3 — Page decision

Record the approved decision in this document or the supporting research document.

### Step 4 — Wireframe

Create a low-fidelity page structure before choosing final visual styling.

### Step 5 — UI system

Apply the shared colours, typography, components, spacing, animation, accessibility, and responsive rules.

### Step 6 — Implementation

Build only after the page decision and wireframe are accepted.

### Step 7 — Verification

Test permissions, emergency scenarios, error states, offline behaviour, audit events, and accessibility.

## 5. Common People application

The Common People application should be intentionally simple. It is not a complex dashboard or medical record system.

### 5.1 Main functions

- request emergency help with one large button;
- share location when permission is available;
- manually select a location if GPS is unavailable;
- optionally record a voice message;
- show the emergency request status;
- communicate with the ambulance through a controlled channel;
- see the confirmed hospital destination;
- access emergency helplines and basic first-aid guidance.

The first connection from a citizen request is the Ambulance Driver. The Hospital receives the case when patient information is available and/or the ambulance destination is selected and confirmed. A request without patient details still creates an ambulance response; missing information must not block help.

### 5.2 Main pages

1. Home / Emergency SOS
2. Location confirmation
3. Optional voice message
4. Request submitted
5. Live emergency tracking
6. Requester and patient information
7. Communication with ambulance
8. Emergency history
9. Profile and verification

### 5.3 SOS design

The home page should have one dominant action: `Request Emergency Help`.

After pressing the button:

- capture location if permission exists;
- allow manual location selection if needed;
- optionally collect a short voice message;
- show a confirmation state;
- create the emergency request;
- show a tracking reference and current status.

Voice and location should improve the response but should not block the SOS when unavailable.

### 5.4 Citizen verification

Registered citizen accounts may provide:

- full name;
- mobile number;
- email, if available;
- address;
- city/district/state;
- identity proof type or upload if required by the deployment;
- consent to process the information.

Verification states:

- pending;
- verified;
- rejected;
- needs correction;
- suspended.

Admin approval should not block an emergency request. A request may be labelled as verified citizen, pending verification, or guest request.

### 5.5 Requester versus patient

The person pressing SOS may be a bystander and may not be the patient. The system should keep these concepts separate:

- requester/reporter name and contact;
- patient age or age group, if known;
- patient condition or emergency type;
- incident location;
- optional notes or voice message.

### 5.6 Citizen request routing

- **Patient information provided:** send a preliminary patient summary with the emergency request and share relevant information with the confirmed Hospital when the case is routed there.
- **Patient information not provided:** connect the request to an Ambulance Driver first; the driver or Admin can collect or update the information later.
- **Hospital connection:** begins when the Hospital is selected/confirmed or when the ambulance workflow requires hospital coordination.
- **Privacy:** share only the minimum information required by the next responder.

### 5.7 Citizen history

Citizen history should remain basic. Each previous request can show:

- patient/request description;
- origin or incident location;
- destination hospital, if assigned;
- assigned ambulance/driver, if available;
- date and time;
- final status.

Detailed clinical records remain with the Hospital and are not shown in citizen history.

## 6. Ambulance Driver application

The driver application should be task-focused, usable while moving, and require minimal typing.

### 6.1 Driver status

The driver manually controls only:

- `Available`;
- `Out of Service`.

The system derives:

- `Busy` when a driver accepts an active emergency or has a patient;
- `Available` after the case and handover are completed;
- `Out of Service` when manually selected or suspended by Admin.

The driver must not manually select `Busy`.

### 6.2 Driver and ambulance registration

Driver details:

- full name;
- mobile number;
- email address;
- address;
- driver/government ID proof;
- driving licence number and expiry;
- profile photo if required;
- ambulance assignment.

Ambulance details:

- registration number;
- ambulance type;
- service/provider name;
- base location;
- GPS location;
- ambulance contact number;
- equipment/capability information;
- registration and permit documents.

Emergency contact is not required for the first design.

### 6.3 Main pages

1. Login
2. Driver home / duty status
3. Incoming emergency request
4. Active emergency case
5. Live navigation and location sharing
6. Requester/patient communication
7. Hospital destination
8. Arrival confirmation
9. Patient handover
10. Completed case history
11. Driver and ambulance profile

### 6.4 Driver home request experience

New emergency requests should appear directly on the Driver Home page as a prominent pop-up/card, similar to a delivery rider receiving a new job:

- emergency alert sound/visual indicator;
- incident type;
- pickup location;
- distance/estimated arrival;
- patient summary if provided;
- requester contact option;
- response countdown;
- `Accept` and `Reject` actions.

The request must also appear in the request list if the driver dismisses the pop-up. A timeout returns the request to Admin dispatch rather than silently losing it.

### 6.4 Location tracking

Driver location is tracked during active duty and emergency work:

- Admin can see current location;
- the assigned Hospital can see the relevant incoming ambulance;
- the driver can see when tracking is active;
- tracking pauses when Out of Service, subject to deployment policy;
- show last update time and GPS-stale status;
- preserve location history for the active case and audit requirements.

### 6.5 Driver actions

- accept emergency;
- reject with reason;
- start route;
- share location;
- call/message requester through a controlled channel;
- update emergency status;
- mark arrived at scene;
- mark patient picked up;
- start hospital route;
- mark arrived at hospital;
- complete handover;
- request escalation or assistance.

## 7. Hospital application

One Hospital application is sufficient. Hospitals can create multiple staff accounts under the same hospital, all using the same login page.

### 7.1 Hospital registration

Hospital details:

- official hospital name;
- registration or licence number;
- hospital type;
- full address;
- state, district, city, and PIN code;
- main hospital phone;
- main hospital email;
- emergency desk phone;
- emergency desk email;
- website if available.

Location:

- search address on a map;
- select the exact hospital location;
- automatically store latitude and longitude;
- show a map preview;
- allow correction if the pin is inaccurate.

Capabilities:

- accepting emergency patients;
- trauma care;
- critical/ICU care;
- cardiac care;
- pediatric emergency;
- obstetric emergency;
- ambulance receiving;
- operational status: Open, Limited Capacity, Temporarily Unavailable.

Exact bed counts are not required for the initial design. Hospitals can share operational availability and capabilities without exposing detailed internal resource information.

### 7.2 Hospital account model

There is one Hospital portal and one Hospital Admin account. The Hospital Admin can invite staff accounts.

Staff roles may include:

- Hospital Admin;
- Emergency Desk;
- Doctor;
- Nurse;
- Reception/Coordinator.

All users use the same login page, but each user has a separate account and role permissions. Shared credentials are not allowed.

### 7.3 Hospital pages

1. Login
2. Hospital Overview
3. Incoming Ambulances
4. Admission Requests
5. Emergency Case Details
6. Patient Handover
7. Previous Admitted Cases
8. Hospital Status and Capabilities
9. Hospital Staff Accounts
10. Hospital Profile and Settings

### 7.4 Hospital Overview

The landing page should show:

- pending admission requests;
- ambulances currently coming;
- estimated arrivals;
- accepted cases today;
- handover pending;
- recently completed handovers;
- current hospital operational status;
- emergency desk status;
- last synchronization time;
- urgent alerts.

Main actions:

- `View Incoming Ambulances`;
- `Review Admission Requests`;
- `Update Hospital Status`;
- `View Active Cases`;
- `View Patient History`;
- `Contact Admin`.

### 7.5 Incoming ambulance information

For an ambulance connected to the Hospital, show:

- case ID;
- emergency type;
- minimal patient summary;
- ambulance number;
- driver/crew name;
- current location;
- estimated arrival time;
- hospital acceptance status;
- current emergency status;
- last location update;
- priority;
- relevant notes or attachments.

Actions:

- accept patient;
- decline request with reason;
- view case;
- track ambulance;
- contact crew;
- notify emergency team;
- mark arrived;
- confirm handover.

### 7.6 Hospital-owned data

The central RESQ system should store coordination information only:

- hospital profile and location;
- operational status;
- admission requests;
- case ID;
- minimal patient summary;
- ambulance assignment and ETA;
- acceptance status;
- handover status;
- audit events.

Detailed clinical information should remain under the Hospital's controlled local storage:

- complete medical record;
- treatment notes;
- laboratory reports;
- detailed attachments;
- internal hospital documents;
- billing or internal information.

Local storage still requires encryption, backups, access control, synchronization logs, and recovery planning. The system must not rely on one local computer as the only copy of a critical record.

## 8. Admin application

The Admin application coordinates the full network and provides oversight, intervention, and auditability.

### 8.1 Visual direction

Initial theme direction:

- black, white, and green as the main palette;
- light background for clarity;
- black/dark charcoal text and navigation;
- green for active, verified, available, and successful states;
- red/amber only for emergency risk, failure, overdue, or escalation;
- clean borders, subtle radius, and clear spacing;
- professional, calm, government-operations feel.

### 8.2 Animation direction

Use purposeful animation only:

- subtle row highlight for a new emergency;
- smooth status transition;
- gentle live map-marker movement;
- skeleton loading or compact progress indicator;
- short modal/panel transition;
- brief success confirmation;
- controlled pulse for critical alert.

Respect reduced-motion preferences. Animation must never be the only way to communicate important information.

### 8.3 Admin pages

1. Login and secure access
2. Admin Overview
3. Live Ambulance Coordination
4. Emergency Cases
5. Common People
6. Ambulance Drivers
7. Hospitals
8. Admins
9. Audit History
10. System Health and Settings

### 8.4 Admin global search

The Admin application requires a global search in the top bar. It should search across authorized records such as:

- emergency/case ID;
- citizen/requester name or mobile number;
- patient reference;
- ambulance registration number;
- driver name or account;
- hospital name or registration number;
- admin/staff email;
- location or address.

Search results must be role-scoped and paginated. Sensitive records should be audit-logged when opened. Search suggestions must not expose unrestricted patient information. Each result should show the record type, status, last update, and a link to the relevant detail page.

### 8.4 Admin Overview

Show:

- active emergencies;
- unassigned cases;
- overdue cases;
- escalated cases;
- current ambulance coordination;
- hospital operational status;
- recent activity;
- system connection health;
- last synchronization time.

### 8.5 Live ambulance coordination

Show:

- available ambulances;
- automatically busy ambulances;
- out-of-service ambulances;
- driver and crew;
- current case;
- live or last known location;
- last GPS update;
- ETA;
- hospital destination;
- communication status.

Admin actions:

- assign ambulance;
- reassign ambulance;
- mark unavailable/out of service;
- view route;
- contact driver;
- view current case;
- escalate delay;
- view location history.

### 8.6 Admin emergency cases

Show:

- new cases;
- unassigned cases;
- hospital acceptance pending;
- ambulance en route;
- arrived cases;
- handover pending;
- escalated cases;
- completed cases;
- cancelled or duplicate cases.

Each case should include case ID, emergency type, location, requester, patient summary, ambulance, driver, hospital, priority, current status, timestamps, timeline, media, and audit history according to permission.

### 8.7 Admin user tabs

Users should be database-backed and separated by role:

- Common People;
- Ambulance Drivers;
- Hospitals;
- Admins.

Each tab has its own fields, filters, actions, and permissions. Shared functions include view, update, activate, deactivate, archive/delete where legally permitted, audit history, and last activity.

Admins can create and manage Admin accounts only with stronger permissions and a complete audit record.

## 9. Account, invitation, and authentication plan

### 9.1 Email verification

Final system requirement:

- email verification is required for account types where email is used;
- invited users accept through the email invitation;
- invitation links expire;
- Admin can resend or cancel invitations;
- account remains Pending until accepted;
- acceptance is recorded in audit history.

During development, email verification may be bypassed through a development-only setting. That bypass must be disabled before real-user testing or production deployment.

### 9.2 Password and automatic login

The system must never store raw passwords.

First login:

- user enters email and password;
- system checks email verification and account approval;
- system may require OTP/MFA;
- secure session is created.

Future login:

- secure session token or refresh token;
- biometric/PIN where supported;
- OS password manager;
- passkey where supported;
- OTP recovery.

Automatic login must use a secure device session, not automatic storage of the original password.

### 9.3 Account controls

Every relevant account page should support:

- view details;
- update details;
- activate/deactivate;
- suspend;
- archive/delete where permitted;
- reset access;
- revoke all sessions;
- view audit history.

Deletion should normally be soft deletion or archival where the account is connected to emergency, hospital, ambulance, or audit records.

## 10. Communication and privacy

The person pressing SOS may be a bystander. The requester and patient must remain separate concepts.

The Ambulance Driver may receive:

- requester name;
- requester location;
- patient age or age group if provided;
- emergency type;
- voice/text message;
- safe contact option.

Do not expose a citizen's direct mobile number by default. Use in-app messaging or a masked/relay call where possible.

Communication must be:

- limited to the active emergency;
- recorded against the case;
- visible to authorized roles;
- reportable/blockable;
- unavailable after case closure except through authorized history.

## 11. Global actions and data safety

Update, deactivate, and deletion controls are required where appropriate, but they should not be identical on every page.

Examples:

- account: deactivate, suspend, archive;
- ambulance: mark out of service; preserve movement history;
- hospital: suspend/deactivate; preserve cases;
- emergency: cancel/close with reason; do not casually delete;
- media: delete only with permission and audit record;
- admin: require stronger authorization and confirmation.

Every sensitive action requires:

- permission check;
- confirmation;
- reason where appropriate;
- actor identity;
- timestamp;
- before/after values;
- audit record.

## 12. Shared UI rules

Every application should have:

- clear loading state;
- empty state;
- error and retry state;
- offline/reconnecting state;
- permission-denied state;
- stale-data state;
- success state;
- accessible text labels;
- keyboard support for web applications;
- touch targets suitable for mobile use;
- no critical information communicated only through colour, sound, or vibration.

The visual style may differ by application, but all applications must use consistent terminology for emergency states, roles, timestamps, and permissions.

## 13. Implementation order after approval

### Phase 0 — Design and research

1. Confirm the four application boundaries.
2. Finish Common People page decisions.
3. Finish Ambulance Driver page decisions.
4. Finish Hospital page decisions.
5. Finish Admin page decisions.
6. Confirm legal, medical, privacy, security, accessibility, and government requirements.
7. Create wireframes and shared design system.

### Phase 1 — Shared foundation

1. Authentication and role permissions.
2. Email invitation/verification flow.
3. Secure sessions and account controls.
4. Emergency domain and state machine.
5. Audit history.
6. Real-time event foundation.

### Phase 2 — Core emergency flow

1. Common People SOS and tracking.
2. Ambulance Driver acceptance and location tracking.
3. Admin coordination and case oversight.
4. Hospital admission request and acceptance.
5. Hospital arrival and handover.

### Phase 3 — Operational completeness

1. User and organization management.
2. Hospital and ambulance verification.
3. Local hospital data synchronization.
4. Offline/retry handling.
5. Media and voice uploads.
6. Alerts and escalation.

### Phase 4 — Intelligence and refinement

1. AI transcription and structured summaries.
2. Matching recommendations with human approval.
3. Analytics and reporting.
4. Accessibility and language improvements.
5. Security testing and government pilot readiness.

## 14. Definition of ready for implementation

A page is ready to build only when:

- its user and purpose are clear;
- its inputs and placement are decided;
- its buttons and high-risk actions are decided;
- its permissions are defined;
- its backend data is known;
- its loading, empty, error, offline, and stale states are designed;
- its privacy and retention needs are understood;
- its audit events are defined;
- its acceptance criteria are written;
- the relevant stakeholder has approved it.

## 15. Approved UI/UX design decisions

The overall RESQ UI/UX design system has been approved as the baseline for all four applications:

### 15.1 Shared design language
- **Style:** Clean, trustworthy, government-ready visual language with consistent spacing (4/8-unit scale), hairline borders, subtle shadows reserved for floating overlays, tabular numerals for IDs/ETAs/timers/coordinates, and uniform stroke icons.
- **Accessibility:** Minimum 48×48 mobile touch targets (56–64 height for primary one-hand driver actions), keyboard support on web, and **never communicate critical status through colour, sound, vibration, or animation alone** (always pair with icon + text label).
- **Universal states (all 4 apps):** `Loading` (skeletons), `Empty`, `Error` (with retry), `Offline / Reconnecting`, `Permission Denied` (with non-blocking fallback), `Stale Data / GPS Stale`, `Success`, and `Sensitive Confirmation Modal` (with mandatory reason where required and audit notice).
- **Motion:** Purposeful subtle animations only (new-row highlight, smooth status transition, gentle marker glide, short modal transitions, controlled alert pulse, success settle), all respecting reduced-motion preferences.

### 15.2 Application themes & approved screen concepts
- **Common People mobile app:** Soft white/light calm interface; single dominant circular **`Request Emergency Help`** SOS button (signal red reserved strictly for SOS); two quiet secondary pills (helplines, basic first aid); 3-item bottom nav (`SOS`, `History`, `Profile`); requester vs patient separation; basic history only (no clinical records).
- **Ambulance Driver mobile app:** High-visibility dark navy/near-black base with signal green active states; manual **`Available`** / **`Out of Service`** toggle only (`Busy — Active Case` is system-derived and locked); delivery-rider-style incoming request pop-up card with alert, sound/vibration + text, countdown, `Accept Case` / `Reject`; one obvious primary action per screen; nearby hospitals grouped by `Within 2.5 km`, `Within 5 km`, `Within 10 km`.
- **Hospital web application:** Clean white/light interface with black/dark text; green = available/accepted/verified, amber = pending/limited capacity, red = urgent/failed/declined; simple operational availability (`Open`, `Limited Capacity`, `Temporarily Unavailable`) instead of exact bed-count dashboards; clear separation between central coordination data and hospital-owned local clinical records.
- **Admin web application:** Black/charcoal sidebar, white workspace, signal green active/healthy states; top bar with global search (role-scoped, paginated, audit-logged on sensitive access), notifications, system health pill, and profile; database-backed role tabs (`Common People`, `Ambulance Drivers`, `Hospitals`, `Admins`); confirmation + reason + immutable audit trail for sensitive actions.

## 16. Current next step

Continue the design conversation page by page. The next detailed decision should be the first page of the Common People application, beginning with the visual layout and exact behaviour of the large emergency SOS button.
