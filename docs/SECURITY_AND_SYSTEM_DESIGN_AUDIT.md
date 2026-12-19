# RESQ whole-app audit and target system design

**Review date:** 2026-12-20  
**Review type:** Static repository review of the citizen, ambulance, hospital, admin, API, database, real-time, AI/media, and container deployment code.  
**Decision:** RESQ is a promising prototype, but this repository is **not ready for government or emergency-service production use**.

This is a code and configuration review, not a penetration test, clinical safety case, privacy impact assessment, independent security assessment, load test, or review of the deployed cloud account. Findings below are grounded in the checked-in implementation. A pilot decision still needs accountable government, clinical, privacy, security, and operations owners.

## Follow-up implementation status

Code-level remediations made after this review:

- **F-01:** New public crew registrations can no longer attach to an existing unit. New units start out of service with inactive crew accounts. Vehicle approval does not activate crew; an administrator must verify and activate each person. Previously created accounts still need an operator-led identity and assignment review.
- **F-02:** Emergency image reads, writes, and upload-signature requests now use the backend's case-access check. The object-storage and media-retention redesign remains outstanding.
- **F-03/F-04:** Production settings now fail startup for debug mode, default/short JWT secrets, missing DB configuration, non-HTTPS/wildcard CORS origins, or enabled external AI. PostgreSQL TLS now verifies certificates and hostnames, with optional private CA configuration. The actual deployment must still supply correct production values and a trusted CA.
- **F-05:** The ambulance web token now uses tab-scoped `sessionStorage` instead of persistent `localStorage`; an HttpOnly cookie/BFF session is still the stronger target.
- **F-06:** Citizen and ambulance release builds now reject non-HTTPS or missing API URLs. Production TLS termination and native release configuration remain deployment work.
- **F-08:** Socket emergency authorization now denies access on database/session errors.
- **F-10:** Unlocated emergencies and units without coordinates updated in the last five minutes no longer receive proximity-based ambulance offers. The accept endpoint now checks citizen ownership, unit availability, fresh GPS, and a 10 km radius. GPS updates with timestamps more than five minutes old or 30 seconds in the future are rejected. Such requests still need a real dispatcher-assisted assignment workflow. The offer event name now matches the ambulance client listener.
- **F-12:** External AI processing is opt-in in development and blocked in production until governance approval is implemented.
- **F-15:** Removed manually entered bed/OT counts from the hospital profile. Matching now uses the facility's explicit Open/Limited/Diverting intake status and ignores stored bed-count fields; the portal labels status as self-reported and shows its last update time.
- **F-16:** Hospital and admin Nginx configs now include baseline CSP and browser security headers.

These changes have not had an independent security review. **F-07's durable delivery/retry design, F-09's shared abuse controls, F-11's government identity/MFA integration, F-13's comprehensive tamper-resistant audit, and F-14's high availability/DR remain open.** F-07 is especially important: Socket.IO is still best-effort, so do not rely on it as the only dispatch channel. The no-location flow currently does not have an implemented dispatcher assignment action, so it is still not a complete operational fallback. Authoritative live bed capacity and road-traffic routing also remain out of scope until trusted data integrations exist.

## Executive assessment

The repository contains the beginnings of a useful response-coordination product: role-based screens, a shared API, a relational case model, hospital request handling, status history, and human review of AI extractions. Those features make a prototype demonstrable. They do not yet make it safe to depend on during a life-threatening incident.

The main release blockers are:

1. **Crew enrollment can attach a new public account to an existing ambulance unit by entering its identifier.** The request does not prove employment or require an admin invitation. This can grant access to cases assigned to that unit.
2. **Patient images are not scoped to the user's case assignment.** Any authenticated ambulance crew member can upload to any case, and any ambulance or hospital staff account can read any case's images.
3. **Production security can be misconfigured into permissive behavior.** The default JWT signing key is a development value, the default debug flag is on, Socket.IO allows all origins when debug is on, mobile defaults use HTTP, and PostgreSQL TLS configuration disables certificate verification for the configured hosted database path.
4. **Dispatch offers are transient Socket.IO broadcasts.** There is no durable delivery queue/outbox or acknowledgement/retry model. A disconnected driver can miss an offer, and a post-commit broadcast failure can leave a saved case without a delivered alert.
5. **The ambulance PWA saves its bearer token in `localStorage`.** An XSS defect or compromised browser extension can read it.
6. **Operational and clinical assumptions are too weak for automatic decisions.** The app uses straight-line distance, self-reported hospital capacity, and can dispatch location-less requests to an arbitrary set of units. AI depends on external providers, with no government data-residency/contract controls represented in the repository.

Until the P0/P1 items below are fixed and independently validated, use this system only with synthetic data in a controlled demonstration environment. Do not use it as the sole channel for real emergency dispatch or patient-care decisions.

## Findings

Severity describes likely impact if the current behavior is exposed in a live environment. P0 means block any real-user pilot; P1 means fix before operational use; P2 means resolve before broader rollout.

| ID | Severity | Finding and evidence | Required correction |
|---|---|---|---|
| F-01 | **P0** | **Public ambulance crew registration can claim an existing unit.** [`auth.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/routers/auth.py:52) looks up a supplied vehicle identifier and, if it exists, attaches the new active crew account to it without checking the unit's verification state, an invitation, or an existing crew assignment. A registrant who knows a vehicle identifier may gain that ambulance's case access. | Remove public self-linking to existing units. Create crew accounts from single-use, expiring, admin-issued invitations bound to a specific unit and verified identity. Require approval before activating the account. Review existing users/units for unauthorized links and revoke sessions. |
| F-02 | **P0** | **Patient-image access is not case-scoped.** [`emergencies.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/routers/emergencies.py:466) permits any ambulance crew member to upload to any emergency. The image list at line 524 permits every ambulance crew and hospital staff user to read every emergency's images. The upload signature at line 552 checks only role, not case assignment. | Use one central case-access policy for image read, upload, signature, and all clinical/media endpoints. Permit only the creator where applicable, the assigned unit, the confirmed hospital or an active candidate hospital request, and explicitly authorized dispatch roles. Add regression tests for cross-case denial. |
| F-03 | **P0** | **Production can start with insecure defaults.** [`config.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/config.py:39) defaults the JWT key to a known development value and `DEBUG` to `True`; the validator at line 109 accepts short, predictable keys. [`socket.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/core/socket.py:30) enables `*` Socket.IO origins if debug is true. [`docker-compose.yml`](/home/billa/REPOSE/RESQ_Hackathon/docker-compose.yml:11) explicitly sets `APP_ENV: development`. There is no production compose profile or fail-closed startup policy in this repository. | Require production secrets from a secrets manager and reject known/default values; require `DEBUG=false`, explicit HTTPS origins, and secure cookie/token settings at startup. Separate dev and production deployment manifests and add a deployment gate that inspects the effective runtime configuration. |
| F-04 | **P0** | **Database TLS verification is disabled.** [`database.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/database.py:48) sets `check_hostname=False` and `CERT_NONE` when a hosted PostgreSQL URL requests TLS. Encryption without server verification permits a man-in-the-middle to impersonate the database. | Use provider CA certificates with hostname verification (`verify-full` equivalent); fail startup if production DB TLS is not verified. Rotate credentials if any live deployment used this path. |
| F-05 | **P1** | **Bearer token exposure risk in ambulance PWA.** [`secureStorage.ts`](/home/billa/REPOSE/RESQ_Hackathon/ambulance-mobile/src/services/secureStorage.ts:10) uses `localStorage` on web. Admin/hospital portals use `sessionStorage`, which still remains readable by same-origin JavaScript. | For native, retain OS-backed secure storage. For browser portals, move sessions to `Secure`, `HttpOnly`, `SameSite` cookies through a backend-for-frontend or same-origin gateway; add CSP and XSS defenses. Do not persist long-lived bearer tokens in browser storage. |
| F-06 | **P1** | **Transport is configured as plain HTTP.** The mobile clients default to `http://` in [`ambulance-mobile/src/api/client.ts`](/home/billa/REPOSE/RESQ_Hackathon/ambulance-mobile/src/api/client.ts:20) and [`citizen-mobile/src/api/client.ts`](/home/billa/REPOSE/RESQ_Hackathon/citizen-mobile/src/api/client.ts:11). Compose publishes the API directly on port 8000 and supplies HTTP URLs. | Put all public traffic behind a TLS-terminating gateway; require HTTPS and secure WebSocket (`wss`) in production. Disable cleartext traffic in release mobile builds. |
| F-07 | **P1** | **Dispatch notification delivery is best-effort and in-memory.** [`emergencies.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/routers/emergencies.py:701) emits offers directly after saving the emergency. [`socket.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/core/socket.py:30) uses a process-local Socket.IO server. No durable outbox, queue, acknowledgement, retry, push notification, or multi-instance adapter is present. | Commit an outbox record in the same database transaction as each dispatch state change. A worker must retry delivery, record acknowledgements/timeouts, and escalate to an operator/alternate channel. Use Redis or a managed broker for cross-instance fan-out; keep polling/reconciliation as a fallback. |
| F-08 | **P1** | **Socket room authorization contains a fail-open path.** [`socket.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/core/socket.py:163) returns `True` if the database session is uninitialized. The comment calls this a test fallback, but the same runtime code is importable in production. | Deny access on all database/session errors. Mock the authorization dependency in tests; never put a test-only authorization bypass in production code. Revalidate long-lived socket sessions after account/role changes. |
| F-09 | **P1** | **No abuse controls are implemented on public registration/login or SOS endpoints.** The inspected API configuration and routers contain no rate limiter, bot control, per-account lockout/backoff, or duplicate-SOS/idempotency control. Public registration and login are in [`auth.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/routers/auth.py:32). | Apply gateway and application limits by IP, account, device, and endpoint; add credential-stuffing protections, verified enrollment, SOS idempotency, duplicate detection with a human-safe override, and alerting. Rate limiting must never silently suppress a real emergency. |
| F-10 | **P1** | **Location-less SOS offers can go to arbitrary units.** [`emergencies.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/routers/emergencies.py:684) assigns distance `9999.0` when coordinates are missing, retains these entries, and sends the first five after sorting. No routing/ETA service is used. | Clearly mark location unavailable, ask the caller for an address/landmark or enable a dispatcher-assisted flow, and define an explicit no-GPS policy. Do not represent arbitrary units as nearest. Use road routing/traffic data only with freshness and fallback indicators. |
| F-11 | **P1** | **Admin identity controls are insufficient for government use.** The repository's authentication flow issues a one-hour bearer token after password validation; no MFA/passkey, privileged step-up, refresh/session revocation registry, or admin-specific access policy was found. Public registration and passwords have an eight-character minimum in [`schemas/auth.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/schemas/auth.py:46). | Integrate with the government identity provider where available; require MFA for all staff and step-up for sensitive actions. Add session inventory/revocation, password screening, enrollment verification, and per-role/per-organization authorization. |
| F-12 | **P1** | **Sensitive data is sent to external AI services.** [`groq.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/services/groq.py:80) sends transcript text to an external LLM; the speech service similarly integrates an external transcription provider. Code prompts require review for extracted observations, but no data classification, consent/notice, residency, retention, contractual configuration, or provider outage operating procedure is represented. | Default AI off until approved by the data controller. Use de-identified/minimized payloads where possible, approved regional endpoints and contractual controls, explicit human confirmation, provenance/model/version records, and a non-AI workflow with equivalent safety. AI must never dispatch, diagnose, or override a clinician. |
| F-13 | **P1** | **Audit history is not a tamper-resistant, comprehensive audit service.** Emergency events are stored in [`emergency_history.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/models/emergency_history.py:23), but rows have a cascading emergency foreign key, and the inspected admin/hospital/crew management paths do not consistently record before/after values and actor/reason. The word “immutable” is a model comment, not an enforced storage property. | Create a separate append-only audit stream with actor, tenant, action, target, reason, before/after diff, request ID, timestamp, and source. Restrict writes to the audit service role, export to immutable/WORM storage, and define retention/legal hold. Keep clinical case history separate. |
| F-14 | **P1** | **No high-availability or disaster-recovery design is implemented.** Compose runs one backend and relies on a database URL supplied from outside the repo. No backup schedule, restore test, RPO/RTO, regional failover, queue recovery, or incident runbook is included. Socket.IO is process-local and documented as single-instance. | Define service objectives with the authority, provision multi-zone database and service deployment, encrypted point-in-time backups, tested restore/failover, queue replay, and staffed operational runbooks. |
| F-15 | **P2** | **The matching model can overstate confidence.** [`hospital_matching.py`](/home/billa/REPOSE/RESQ_Hackathon/backend/app/services/hospital_matching.py:130) ranks using straight-line distance and self-reported capacity, and treats missing availability as a conservative score rather than verified live capacity. | Label stale/unknown values explicitly, show why a hospital is suggested, timestamp source data, require human confirmation, and integrate authoritative capacity/road ETA feeds only after governance and outage behavior are agreed. |
| F-16 | **P2** | **Browser security headers and release build controls are missing.** The checked-in [`admin/nginx.conf`](/home/billa/REPOSE/RESQ_Hackathon/admin/nginx.conf:1) and `hospital/nginx.conf` have no CSP or other browser security headers. The mobile Dockerfiles run Expo development servers, not signed release builds. | Add CSP, HSTS, frame/content-type/referrer/permissions policy at the gateway; publish signed native builds and immutable web assets through a production pipeline. Keep developer servers out of production. |

## Application-by-application review

### Citizen

- The current SOS flow depends on account registration/login and network access. The product should provide a low-friction emergency path for a frightened caller, a bystander, or someone with limited connectivity. The official local emergency number and a clear “request sent / not sent” state must remain available.
- The client can capture location, but the system needs visible accuracy, timestamp, permission-denied, stale-location, and manual landmark/address states. A successful API response must not be presented as proof that a unit accepted the request.
- Offline first-aid content is useful, but the app must distinguish guidance from emergency dispatch and clinical advice.
- A requester may be a bystander rather than the patient. Keep requester identity/contact and patient information as separate data with separate consent and access rules.

### Ambulance crew

- Incoming offers and status updates rely on active app/socket connectivity. Background operation, lock-screen alerting, push delivery, acknowledgement, reconnect reconciliation, and safe stale-data handling are not complete enough to depend on a PWA alone.
- Public registration must not be able to link a person to an approved vehicle. Crew and vehicle credentials should be verified by an authority, and a dispatcher should be able to revoke a driver or unit immediately.
- Make `BUSY` derived from an active case and prevent unsafe manual transitions. Show last-known GPS timestamp and communication loss in text.

### Hospital

- Hospital approval and admission-request workflows exist, but availability is reported by staff and should not be represented as a live bed inventory unless integrated and kept fresh.
- Hospital personnel must see only cases for their facility that have a current request or confirmed assignment. Enforce this on every REST, media, export, and socket path.
- Separate patient care records held by a hospital from the cross-agency minimum emergency handover record.

### Admin / dispatch

- Admin has fleet, hospital, user, case, and health pages. A production dispatch console also needs durable alert acknowledgement, queue visibility, manual assignment/reassignment with reason, escalation timers, communication controls, incident timeline, system degradation banner, and audit access.
- Privileged actions require individual named accounts, MFA, least privilege, reason capture, and reviewable audit records. Shared administrator accounts are unacceptable.
- The dispatcher should have a clear manual mode for network, GPS, or integration failure and never rely on a green connection indicator alone.

### Backend and data

- The API already contains valuable role checks, schemas, migrations, concurrency handling for hospital acceptance, and some emergency history. The authorization policy is nevertheless duplicated across routers and is incomplete for media/socket edge paths.
- Emergency data is stored in broad JSON fields. Before government use, define typed/validated clinical elements, provenance, source timestamps, correction history, classification, retention, export, and deletion/legal hold policies.
- Direct `BackgroundTasks` and Socket.IO emissions are not a durable workflow engine. Any operation whose failure could delay care must be persisted and observable.

## Target system design

Use a **modular monolith first**: one well-structured API application and one relational source of truth, with durable asynchronous workers. Split services only when measured scale, independent ownership, or regulatory boundaries justify it. The following is a target design, not a claim about the current deployment.

```mermaid
flowchart LR
  C[Citizen app] --> EDGE[Government edge: DNS, DDoS/WAF, TLS, rate limits]
  A[Ambulance app] --> EDGE
  H[Hospital portal] --> EDGE
  D[Dispatch console] --> EDGE
  EDGE --> BFF[Web BFF / API gateway<br/>secure session cookies for browsers]
  EDGE --> API[RESQ API<br/>identity, policy, cases, dispatch]
  BFF --> API
  API --> IDP[Government identity provider<br/>MFA, staff lifecycle]
  API --> DB[(PostgreSQL HA<br/>cases, assignments, outbox, audit refs)]
  API --> OBJ[Private object storage<br/>short-lived signed access, scan/quarantine]
  DB --> WORKER[Outbox + durable workers]
  WORKER --> BUS[(Managed message broker)]
  BUS --> RT[Realtime gateway<br/>Redis adapter / WebSocket]
  BUS --> PUSH[Push/SMS/voice provider<br/>approved, acknowledged fallback]
  RT --> A
  RT --> H
  RT --> D
  WORKER --> ROUTE[Approved routing / ETA source]
  WORKER --> AI[Optional governed AI adapter<br/>redacted/minimized, human-reviewed]
  API --> AUDIT[Append-only audit export<br/>immutable retention]
  WORKER --> MON[Monitoring, alerting, tracing, on-call]
  API --> MON
```

### Trust boundaries and core rules

1. **Identity:** Government IdP for staff where possible. Citizens may use a low-friction verified or pseudonymous pathway determined by policy. Every staff identity is named, MFA-protected, organization-bound, and revocable. Crew enrollment uses a one-time invitation tied to a verified ambulance unit.
2. **Authorization:** Central policy evaluates `actor + role + organization + case relationship + action + case state`. Default deny. Admin access is scoped and audited. No endpoint uses role membership alone to grant clinical-record access.
3. **Transport:** TLS 1.2+ at every network boundary; WSS for real-time; verified TLS to database, broker, object storage, and identity provider. Secrets are held in a managed secret store and rotated.
4. **Case source of truth:** PostgreSQL owns case state, assignment, hospital requests, status transitions, and outbox records. Use transactions and optimistic/version checks for transitions. Store structured clinical data with source, author, and time. Do not treat client state or socket events as authoritative.
5. **Dispatch delivery:** Case creation and offer records commit together. A worker sends offers and records each attempt, delivery, acknowledgement, rejection, expiry, and escalation. Reconnect performs API reconciliation. Push/SMS/voice is a governed fallback, not a replacement for dispatch oversight.
6. **Realtime:** WebSockets carry hints and low-latency updates, never the only copy of a task. Every message has an event ID, case version, timestamp, and minimal payload. Clients deduplicate and fetch current authorized state over REST.
7. **Media:** Private object storage with per-case random object IDs, short-lived scoped upload/download URLs, file content validation, size caps, malware scanning, encryption, retention, and audit. Never store public patient-image URLs in broadly returned case JSON.
8. **AI and routing:** Optional adapters behind explicit policy. AI output is untrusted draft text with provenance and mandatory professional review. Routing/capacity values include provider, capture time, accuracy/confidence, and stale/unknown flags. Failures fall back to human dispatch.
9. **Audit:** Append-only event stream for authentication, access to sensitive cases/media, exports, admin decisions, assignment changes, and clinical transitions. Store immutable exports separately from operational case tables.
10. **Operations:** Multi-zone API and database, durable broker, health/dependency checks, on-call alerting, runbooks, tested backup/restore, failover, capacity limits, and a manual continuity plan.

### Emergency workflow and state ownership

```mermaid
stateDiagram-v2
  [*] --> RECEIVED
  RECEIVED --> NEEDS_LOCATION: location missing or uncertain
  NEEDS_LOCATION --> DISPATCH_READY: caller/dispatcher confirms usable location
  RECEIVED --> DISPATCH_READY: valid location and minimum required fields
  DISPATCH_READY --> OFFERED: durable offers created
  OFFERED --> ASSIGNED: crew accepts with atomic claim
  OFFERED --> ESCALATED: timeout, no acknowledgement, or all decline
  ESCALATED --> OFFERED: dispatcher reissues or broadens search
  ESCALATED --> MANUAL_COORDINATION: operator takes control
  ASSIGNED --> EN_ROUTE: crew confirms departure
  EN_ROUTE --> ARRIVED: crew confirms arrival
  ARRIVED --> HANDOVER: hospital accepts handover
  HANDOVER --> CLOSED: authorized closure and required record
  RECEIVED --> CANCELLED: authorized cancellation with reason
  OFFERED --> CANCELLED: authorized cancellation with reason
```

Every transition is an API command with actor, policy check, expected prior version, idempotency key, timestamp, and audit event. Client-side optimistic state is provisional until the API confirms it. Expired offers and missed acknowledgements are handled by a worker and visible to dispatch.

## Remediation sequence

### Phase 0 — Stop unsafe access (before any real-user pilot)

1. Disable public crew linking; add invitation-bound crew enrollment and unit association controls.
2. Apply a shared case-access policy to all emergency, clinical, image, audio, and upload-signature APIs and socket joins. Remove the fail-open socket path.
3. Rotate/require strong production secrets; enforce startup validation for `DEBUG=false`, production origins, HTTPS, verified database TLS, and no development server.
4. Move ambulance web tokens out of `localStorage`; add production CSP/security headers.
5. Add targeted regression tests for cross-unit/cross-hospital access, unverified crew enrollment, production configuration rejection, socket DB errors, and revocation. Run an external penetration test before pilot data.

### Phase 1 — Make emergency delivery dependable

1. Add transactional outbox, worker, retry/backoff, idempotency, driver acknowledgement, escalation, and disconnected-client reconciliation.
2. Define missing-GPS/manual location workflow and no-location dispatch policy with actual dispatch personnel.
3. Add operational state and data freshness cues to every role; distinguish request submitted, offer delivered, crew accepted, and unit en route.
4. Establish HA database, encrypted backups, restore drills, monitoring, on-call ownership, and service objectives.

### Phase 2 — Government security and governance

1. Integrate staff identity/MFA, lifecycle provisioning, privileged access review, and session revocation.
2. Approve data classification, purpose limitation, consent/notice, data residency, AI/vendor contracts, retention/deletion, breach response, and lawful audit access.
3. Implement private media handling, comprehensive append-only audit, secure exports, and key management.
4. Perform threat modeling, privacy impact assessment, clinical safety review, accessibility/language testing, load/failover testing, and independent security assessment.

### Phase 3 — Controlled pilot

1. Pilot in one defined area with synthetic then consented/approved data and a staffed dispatch center.
2. Keep existing emergency call channels active; RESQ must not be the only route to help.
3. Define stop conditions: alert delivery/acknowledgement failure, GPS quality failure, authorization incident, data loss, or inability to operate manually.
4. Expand only after measured response times, reliability, accessibility, safety, and security meet authority-approved thresholds.

## Acceptance gates for operational use

- No public self-enrollment can attach to an approved ambulance or hospital.
- Automated authorization tests prove that unrelated citizens, crews, hospitals, and admins cannot read or alter a case or its media.
- Production startup rejects default secrets, debug mode, wildcard origins, HTTP endpoints, unverified DB TLS, and developer servers.
- Dispatch offers survive API process restarts, retry until acknowledged or escalated, and are visible in the operator console with age and delivery state.
- Reconnect restores authoritative case state; duplicate requests/events are safely deduplicated.
- Clinicians and dispatchers have a tested manual fallback when app, network, provider, GPS, or AI service is unavailable.
- Backup restore, regional/service failover, on-call response, incident handling, and audit review have been exercised and signed off.
- Security, privacy, clinical safety, accessibility, and government data governance owners approve the pilot boundary and residual risks.
