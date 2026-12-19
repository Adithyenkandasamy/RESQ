# RESQ Product Research Plan

**Status:** Research only — no UI or feature implementation is authorized by this document  
**Scope:** Common People, Ambulance Driver, Hospital, and Admin applications  
**Working jurisdiction:** India  
**Purpose:** establish what a government-facing emergency coordination product should contain before we design or build pages.

> This is product and compliance research, not legal or medical advice. Before a production pilot, the relevant government department, hospital leadership, medical director, privacy officer, security team, and legal counsel must approve the operating model and clinical protocols.

## 1. Research approach

We will research one application at a time, and one page at a time. For every page we will answer:

1. Who uses this page and what decision are they making?
2. What information must be visible before they act?
3. What inputs are needed, and which are optional?
4. What is the primary action, and what can go wrong after it is pressed?
5. Which actions require confirmation, a reason, a second person, or an audit record?
6. What should happen when the network, GPS, notification, media upload, or AI is unavailable?
7. What personal, health, location, or operational data is exposed on this page?
8. What law, policy, clinical protocol, or government SOP affects the page?
9. What backend data, event, permission, and audit record are required?
10. How will we test the page with real operators and emergency scenarios?

## 2. Product principles for a government-facing system

- **Human accountability:** the responsible operator is always clear; automation cannot hide who approved an action.
- **Emergency first:** the product must work when time, connectivity, staffing, and information are limited.
- **Minimum necessary data:** collect and reveal only what the role needs for the current emergency.
- **Explainable assistance:** every recommendation shows its source, time, confidence/limitations, and the human decision required.
- **Auditability:** important actions produce a durable record containing actor, role, timestamp, reason, before-state, and after-state.
- **Interoperability:** design for existing emergency, hospital, health-facility, and government systems instead of creating an isolated data island.
- **Inclusion:** support local languages, accessibility, low bandwidth, assisted operation, and users without smartphones.
- **Graceful failure:** if AI, maps, sockets, media, or a third-party integration fails, the core emergency workflow remains usable.

## 2.1 Initial Admin visual direction

The initial Admin application design direction agreed for discussion is a professional black, white, and green theme:

- white/light neutral workspace;
- black or dark charcoal text and navigation;
- green for active, verified, available, and successful states;
- red and amber only for risk, failure, overdue, and escalation;
- subtle, purposeful animations for live updates, loading, and confirmations;
- reduced-motion support and no information conveyed through animation alone.

This is a design direction, not a final visual system. We will decide exact colors, typography, spacing, component shapes, and animation timing during the Admin page conversations.

## 2.2 Admin user-management design direction

The Admin application should present database-backed users in separate role tabs:

- Common People;
- Ambulance Drivers;
- Hospitals;
- Admins.

The Admins tab represents administrators created or managed by authorized admins. Each tab will be designed separately because its fields, filters, actions, and permission rules are different. We will not use one generic user table for all roles.

## 3. Four-application research inventory

These are research targets, not final screens. We will approve each page after its inputs, placement, actions, and safety states are documented. We should not assume the Admin application is more important than the other three.

| Order | Page | Main operator job | Research questions |
|---:|---|---|---|
| 1 | Sign in and secure access | Enter the system safely | SSO/MFA, shift handover, account recovery, session timeout, device trust, accessibility |
| 2 | Admin overview | Understand the network in seconds | Which counters are actionable? What makes an alert urgent? What map/list view works during a surge? |
| 3 | Emergency queue | Find and prioritize active cases | Which filters, sort order, SLA timers, stale indicators, and bulk actions are safe? |
| 4 | Emergency command detail | Coordinate one emergency end to end | Which patient/scene data is necessary? Which actions need approval or a reason? |
| 5 | Hospital matching | Choose or review a destination | How are capability, capacity, ETA, distance, and freshness weighed? When can an operator override? |
| 6 | Ambulance fleet | See available response capacity | What telemetry is reliable enough? How do we show a unit's last known location and connectivity? |
| 7 | Hospital network | Monitor receiving capacity | Which facilities and departments report availability? What proves the value is current? |
| 8 | Alerts and notifications | Notice urgent work without overload | Sound, vibration, visual, browser/device notification, acknowledgement, escalation, quiet hours |
| 9 | Users and access | Manage trusted operators and partners | Role boundaries, hospital/unit association, approval, suspension, least privilege, MFA |
| 10 | Audit and incident history | Reconstruct what happened | Search, export, retention, access logs, corrections, legal hold, supervisor review |
| 11 | System health and integrations | Know whether the system can be trusted now | API, database, sockets, maps, SMS, GPS, AI, storage, backups, incident response |
| 12 | Settings and governance | Configure safely | Which settings are local policy, who can change them, two-person approval, rollback |

## 4. Standard page research sheet

We will fill this sheet before designing each page:

### Page: `[name]`

**User and context**

- Primary role:
- Secondary role:
- Shift/work environment:
- Expected frequency:
- Highest-risk failure:

**Information architecture**

- Entry points:
- Page purpose:
- Header content:
- Primary workspace:
- Right-side panel or modal:
- Navigation/back behaviour:
- Mobile or low-resolution behaviour:

**Inputs**

| Input | Why needed | Type | Required? | Placement | Validation | Sensitive? |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

**Actions**

| Button/action | Placement | Who can use it | Confirmation/reason | Result | Audit event |
|---|---|---|---|---|---|
|  |  |  |  |  |  |

**States to design**

- loading;
- no data;
- new urgent item;
- stale data;
- offline/reconnecting;
- permission denied;
- conflicting update;
- failed mutation;
- success/acknowledgement;
- partial data;
- accessibility and keyboard/screen-reader state.

**Evidence and policy**

- Operational SOP:
- Clinical protocol:
- Privacy/security requirement:
- Accessibility requirement:
- Government integration requirement:
- Open question requiring stakeholder approval:

## 5. AI safety and permitted use

### 5.1 Recommended AI role

AI should be a clearly labelled **decision-support assistant** for trained operators and clinicians. Candidate uses:

- transcribe a crew voice note;
- convert free text into a draft SBAR structure;
- summarize a long emergency timeline;
- identify missing non-clinical information;
- rank hospital candidates using an approved, deterministic policy plus current data;
- detect duplicate-looking incidents for human review;
- translate or simplify text while preserving the original;
- highlight stale, contradictory, or incomplete data.

Each output should display:

- `AI-generated suggestion` label;
- source inputs and their timestamps;
- model/version and generated time;
- confidence or uncertainty wording that an operator can understand;
- a `reviewed by` identity before it becomes operational;
- original content beside any edited/accepted content;
- a way to reject, correct, or report the suggestion.

### 5.2 AI actions that should be prohibited by default

The AI must not independently:

- diagnose a patient;
- prescribe medicines or give a definitive clinical treatment instruction;
- declare a patient safe or non-emergency;
- cancel or downgrade an emergency;
- dispatch or divert an ambulance without an authorized human action;
- confirm a hospital destination without the required human/organizational acceptance;
- invent patient facts, ETA, capacity, or medical history;
- expose sensitive data to an unapproved model/provider;
- silently change a record or overwrite the source evidence.

India's telemedicine guidance states that AI/ML platforms may assist and support a registered medical practitioner, but may not counsel patients or prescribe medicines; the final prescription/counselling must come directly from the registered medical practitioner. RESQ should use this as a conservative product boundary even where a feature is framed as dispatch support rather than telemedicine. See the official [MoHFW technology-platform guidance](https://www.mohfw.gov.in/pdf/Telemedicine.pdf).

### 5.3 AI governance questions for the government pitch

- Who is the accountable human decision-maker for each AI-assisted action?
- What clinical authority approves each protocol and prompt?
- Which data can leave the government environment, if any?
- Can the model be disabled while core operations continue?
- How are model changes evaluated, approved, rolled back, and disclosed?
- How are bias, language quality, false positives, and false negatives tested across districts and populations?
- What is the process when an operator believes the AI caused harm or a missed response?

## 6. Alerts, sound, vibration, and escalation

An emergency alert is a safety workflow, not just a visual component. Research and define:

- alert severity levels and who receives each level;
- sound pattern, volume, visual treatment, and vibration pattern;
- acknowledgement button and acknowledgement deadline;
- repeat/escalate behaviour when nobody acknowledges;
- duplicate suppression so one incident does not create alert storms;
- quiet-hours policy and exceptions for life-safety alerts;
- browser/device permissions and what happens when they are denied;
- accessible alternative for users who cannot hear, see, or feel the alert;
- alert delivery audit: sent, delivered, displayed, acknowledged, escalated, failed;
- fallback channel such as phone/SMS/radio/dispatcher call where policy permits.

For a web Admin app, never rely on vibration alone: browser vibration, background execution, audio autoplay, and device notifications are not uniformly available. The safe baseline is a persistent visual alert, a user-initiated/permissioned sound, an optional device notification, an acknowledgement timer, and a defined human fallback.

## 7. Image, audio, and document uploads

Before enabling uploads, decide:

- exact purpose of every media type;
- whether the upload is necessary for dispatch or only helpful;
- explicit consent/authority and emergency exception process;
- supported formats, size limits, compression, and malware scanning;
- redaction of faces, identity documents, and unrelated bystanders;
- who can view, download, forward, or delete it;
- encryption in transit and at rest;
- immutable original plus versioned annotations;
- retention and deletion schedule;
- audit trail for every view/download/share;
- offline capture and safe retry behaviour;
- what happens if upload fails while the ambulance is moving.

Do not make an image or audio upload a prerequisite for dispatch. Text and location must remain sufficient to start the response.

## 8. India legal, policy, and government-readiness checklist

This is a research checklist for counsel and the government sponsor to validate.

### Privacy and health data

- Map every data field to a purpose, owner, recipient, retention period, and deletion/archival rule.
- Provide a clear, plain-language privacy notice before collection where practicable; record notice/version and consent or other lawful basis.
- Separate public emergency tracking from private patient/crew/hospital information.
- Implement access, correction, grievance, consent withdrawal where applicable, and breach-response processes.
- Use role-based access, least privilege, encryption, secrets management, access reviews, and tamper-evident audit logs.
- Define child-data handling, since emergencies can involve minors.
- Decide whether and how RESQ interoperates with ABDM/HFR/HPR/ABHA; do not imply official integration or endorsement without authorization.

The Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 should be reviewed with the department's privacy/legal team. The official rules require clear, understandable notices with an itemized description of data and specified purposes, with staggered commencement provisions. See the [DPDP Act](https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023.pdf) and [DPDP Rules, 2025](https://www.meity.gov.in/documents/act-and-policies?page=2).

The National Digital Health Mission/ABDM Health Data Management Policy is a useful health-data-by-design reference: purpose limitation, consent, privacy notices, auditability, data quality, and retention/deletion decisions should be explicit. See the official [Health Data Management Policy](https://abdm.gov.in/static/media/health_management_policy_bac9429a79.80f74bc3e039c00acd4f.pdf).

### Emergency and clinical operation

- Confirm which national, state, district, ambulance, hospital, and police/fire coordination SOPs apply.
- Confirm how RESQ relates to the official emergency number and existing control rooms; it must complement, not confuse or compete with, the public emergency route.
- Define who can dispatch, reassign, cancel, escalate, and close an incident.
- Define hospital acceptance, refusal, diversion, stabilization, and handover responsibilities.
- Have a medical director approve first-aid content, triage language, clinical fields, and SBAR terminology.
- Make clear that AI is not a substitute for an RMP or emergency clinician.

### Cybersecurity and operations

- Maintain a named security contact and incident-response runbook.
- Define logs, clock synchronization, alerting, backups, disaster recovery, RTO/RPO, and evidence preservation.
- Review CERT-In directions, including the requirement for applicable organisations to maintain ICT logs securely for a rolling 180 days within India and to support incident reporting requirements. See the official [CERT-In directions](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf).
- Threat-model privileged accounts, public SOS, media uploads, maps, integrations, operator impersonation, insider access, and AI prompt/data leakage.
- Require MFA for privileged access, short-lived sessions/tokens, default-deny permissions, rate limits, anomaly detection, and independent security testing.
- Establish vulnerability disclosure and patching procedures.

### Accessibility and public-service delivery

- Support English plus the languages required by the target state/district.
- Follow applicable government accessibility requirements and test with screen readers, keyboard-only users, low vision, hearing impairment, and low digital literacy.
- Support assisted operation by call-centre/dispatch staff when the citizen cannot use a device.
- Ensure important status and alert information is available in text, not only colour, sound, or vibration.
- Define service-level targets and an offline/manual fallback for outages.

## 9. Government pitch evidence pack

Before pitching a pilot, prepare evidence rather than only screenshots:

1. problem statement and current emergency-response workflow;
2. stakeholder map and responsibility matrix;
3. page-by-page research decisions;
4. emergency lifecycle and escalation SOP;
5. privacy/data-flow diagram and data inventory;
6. AI system card with allowed/prohibited uses and human approval points;
7. security threat model and incident-response plan;
8. accessibility and language plan;
9. interoperability plan and non-endorsement disclaimer where relevant;
10. pilot KPIs, such as acknowledgement time, dispatch time, hospital acceptance time, duplicate rate, handover completeness, uptime, and false-alert rate;
11. training, support, and change-management plan;
12. legal/medical/security sign-off checklist.

## 10. Immediate research sequence

We should now work in this order:

1. Confirm the target state/district and the exact users for all four apps.
2. Research and decide the Common People application pages.
3. Research and decide the Ambulance Driver application pages.
4. Research and decide the Hospital application pages.
5. Research and decide the Admin application pages.
6. Research shared alerting, escalation, privacy, security, and accessibility.
7. Only after these decisions, start wireframes and implementation.

## 11. Current open decisions

- Which Indian state/district and department is the first target?
- Is RESQ an internal government control-room tool, a citizen-facing public service, or both?
- Which existing emergency number/control room must it integrate with?
- Who is medically accountable for triage and AI-assisted content?
- Which operators work in shifts, and what is the handover process?
- What data may be stored, for how long, and in which hosting environment?
- Which integrations are required for the pitch versus the pilot?
- What is the approved fallback when the application is unavailable?

## 12. Research result: Admin Overview page

### 12.1 What this page is for

The Admin Overview is the administrator's first screen after sign-in. Its job is not to show every metric. Its job is to answer, within a few seconds:

1. Is there an emergency needing immediate action?
2. Which cases are unassigned, overdue, escalated, or at risk?
3. Which ambulances and hospitals are available right now?
4. Is the information reliable and current?
5. What should I open next?

The Ministry of Home Affairs' ERSS guidance describes a control-room model with multi-channel emergency inputs, pre-populated location/caller data, case creation and grading, dispatch to field resources, GPS-enabled vehicle dispatch, GIS-based operations, and ongoing field communication. The Admin Overview should therefore be a live operational workspace, not a static KPI page. See the [MHA Nationwide Emergency Response System guidelines](https://www.mha.gov.in/sites/default/files/2023-03/NERSGuideline_2100815_0_0%5B1%5D_0%5B1%5D.pdf) and the newer [ERSS 2.0 guidelines](https://mha.gov.in/files/inline-documents/GuidelinesERSS20_03112026.pdf).

### 12.2 Proposed information hierarchy

```text
Top bar: system health · current shift/operator · notifications · search
        ↓
Urgent action strip: unassigned · overdue · escalated · disconnected
        ↓
Primary workspace: active emergency queue              Live response map
        ↓
Supporting panels: ambulance readiness · hospital readiness · recent activity
        ↓
Footer/status: last sync · data freshness · help/escalation contact
```

The active emergency queue and urgent action strip are more important than charts. Charts may be added below the operational workspace only if they help a decision during the current shift.

### 12.3 Proposed page areas

| Area | Information shown | Primary action |
|---|---|---|
| System health | API, real-time connection, maps, notifications, AI, and storage state | Open system health |
| Urgent action strip | Count and oldest age for unassigned, overdue, escalated, and disconnected cases | Open filtered queue |
| Active emergency queue | Case ID, severity, incident type, location, age, ambulance, hospital, status, last update | Open emergency detail |
| Live response map | Emergency locations, ambulance positions, hospitals, selected-case route, stale markers | Select an item or open map view |
| Ambulance readiness | Available, assigned, en route, busy, out of service, last telemetry | Open fleet |
| Hospital readiness | Accepting status, capability, capacity, last update, pending requests | Open hospital network |
| Recent activity | New case, accepted/declined, assignment, escalation, arrival, handover | Open source case/audit event |

### 12.4 Inputs and controls

The overview should have only controls that help the operator find or act on current work:

| Control | Placement | Decision |
|---|---|---|
| Global search | Top bar | Search case ID, phone/reference, location, ambulance, or hospital; never search unrestricted raw patient data by default |
| Time window | Above metrics/activity | Default to current shift or live; make the active range visible |
| Area/district filter | Above queue and map | Required for multi-district deployments; show the selected scope prominently |
| Emergency status filter | Queue toolbar | Unassigned, active, overdue, escalated, arrived, handover pending, closed |
| Severity/priority filter | Queue toolbar | Use policy-defined labels; do not let an AI score silently redefine priority |
| Refresh/reconnect | Top bar | Manual retry plus visible automatic refresh state |
| Acknowledge alert | Alert banner or notification panel | Records operator acknowledgement and time; does not close the emergency |
| Open queue | Urgent strip/card | Opens the queue with the matching filter already applied |

### 12.5 Buttons and high-risk actions

The Command Overview should not contain a general-purpose `Dispatch` button because dispatch requires case context. It should contain:

- `Open emergency` — primary row/card action;
- `Acknowledge alert` — confirms the operator has seen an alert;
- `Assign ambulance` — available only from a selected emergency with required context;
- `Escalate` — opens a reasoned escalation flow, never a one-click silent mutation;
- `Open fleet` / `Open hospitals` — navigation actions;
- `View audit` — opens the relevant event history;
- `Retry connection` — system recovery action;
- `Emergency help / fallback contact` — always reachable when the system is degraded.

High-impact actions should appear on the Emergency Command Detail page, where the operator can see the full incident, current assignment, hospital responses, location freshness, and audit history before acting.

### 12.6 Alert research decision

For the first design, use a layered alert model:

1. **Persistent visual alert:** a high-contrast banner and queue state for every critical item.
2. **Sound:** enabled only after the operator/browser permits it; include a mute/acknowledge control that does not hide the unresolved item.
3. **Device/browser notification:** optional permissioned fallback.
4. **Vibration:** optional enhancement where the device/browser supports it, never the only alert.
5. **Escalation timer:** if not acknowledged within the policy-defined time, notify the next role or supervisor.
6. **Audit:** record sent, delivered where known, displayed where known, acknowledged, escalated, and failed states.

The overview must distinguish `new`, `acknowledged`, `in progress`, `escalated`, and `resolved`. Acknowledging an alert is not the same as accepting or completing the emergency.

### 12.7 Data freshness rules

Every live value on the overview should show or expose:

- last updated time;
- source, when relevant;
- stale threshold;
- what the operator should do if stale.

Examples:

- stale ambulance GPS: show last known location and `GPS stale`, never “available at current map point”;
- stale hospital capacity: show `capacity not recently confirmed`, do not rank it as fully available;
- disconnected Socket.IO: show `live updates paused` and provide manual refresh;
- delayed AI: hide the suggestion or mark it unavailable; do not block core dispatch.

### 12.8 Accessibility and operating environment

- Keyboard navigation for the queue, filters, alert acknowledgement, and emergency opening.
- Screen-reader text for priority, freshness, connection, and alert state.
- No alert conveyed only through colour, sound, or vibration.
- High-contrast urgent states that remain readable on wall displays and low-quality monitors.
- Large, stable targets for operators working quickly or with limited precision.
- Support for a low-bandwidth list mode when maps or live updates are unavailable.
- Localized labels and time/date formatting according to the deployment policy.

### 12.9 Acceptance criteria for the research decision

The Admin Overview design is ready for wireframing when stakeholders agree that:

- an operator can identify the most urgent unresolved case without opening multiple pages;
- the page clearly separates alert acknowledgement from operational completion;
- every displayed live value has a freshness rule;
- an operator can reach the emergency detail, fleet, hospital, audit, and system-health workflows;
- no AI suggestion can silently change priority or dispatch state;
- critical alerts have visual, audible, accessible, and human-escalation paths;
- the page remains useful in degraded mode;
- the scope of data visible to each Admin role is approved.
