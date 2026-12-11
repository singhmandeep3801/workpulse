# Design and Development of a Transparent Remote Work Productivity Monitoring and Operations Web Application (WorkPulse)

**Final Project Report — Updated Codebase & Verification Edition (2026)**  
**Project Artefact:** WorkPulse (`remote-work-monitor` v1.0.0)  
**Technology Stack:** React 18.3.1, TypeScript 5.6.2, Vite 5.4.21, Tailwind CSS 3.4.13, TanStack Query 5.59, Recharts 2.13, Supabase PostgreSQL (RLS & Realtime) + Local Persistent Engine  
**Verification Status:** Production build passing (`0` errors), Automated test suite `8 / 8` passing (`126.7ms`), Desktop (`1280x800`) and Mobile (`390x844`) browser journeys verified (`0` console errors, `0px` horizontal overflow)

---

## Abstract

With the sustained shift toward remote and hybrid working models, organisations face a recurring operational dilemma: maintaining visibility into project delivery, team capacity, and time spent without eroding employee trust. Commercial electronic monitoring tools frequently rely on invasive surveillance mechanisms—such as automated screenshot capture, keystroke logging, and webcam tracking—which empirical research associates with heightened psychological stress, lower job satisfaction, and no consistent gain in work output.

This project addresses that gap by designing, implementing, and evaluating **WorkPulse**, a transparent, privacy-by-design remote work monitoring and work operations web application developed under the Design Science Research (DSR) methodology. Built with React 18, TypeScript, Tailwind CSS, Vite, Recharts, and a hybrid persistence layer combining Supabase PostgreSQL Row Level Security (RLS) schemas with a zero-configuration local persistent engine, WorkPulse deliberately excludes all invasive surveillance capabilities. Instead, it centres on voluntary, user-initiated time tracking (with reload persistence, manual missed-time entry, and audited revision histories), explicit task and milestone outcomes, visual capacity and scenario planning, weekly timesheet approvals, project margin visibility, and strict role-based data boundaries.

Database Row Level Security policies and domain-layer permission enforcement isolate separate client organisations (multi-tenant isolation), restrict workers to managing their own time entries and assigned tasks, enable managers and finance reviewers to view only authorised operational summaries, and limit external client guests strictly to explicitly published milestones, deliverables, and approved billable hours. Reporting metrics explicitly separate logged effort from delivery outcomes—distinguishing tasks completed in a period, created-cohort completion rates (with transparent denominators), and outstanding or overdue work as of a stated date—preventing logged hours from being misinterpreted as an employee performance score.

Compared with the initial four-screen empty prototype documented in earlier project drafts, the completed WorkPulse codebase spans 47 TypeScript source modules (13,656 lines of code), 18 visual-first pages, a contextual in-app How-To Guide, and 781 lines of PostgreSQL schema and RLS migrations. Verification confirms a zero-error TypeScript and Vite production build, 8/8 passing automated functional, security (OWASP BOLA/RBAC), concurrency, and representative-volume tests, and 16 verified desktop and mobile (`390x844`) browser journeys with zero console errors. Honest remaining boundaries—including live hosted cloud Supabase deployment testing, formal assistive-technology screen-reader evaluation, and voluntary workplace field trials—are clearly documented to uphold academic rigour.

---

## Acknowledgement

I would like to express my sincere gratitude to my project supervisors for their invaluable guidance, constructive critique, and continued support throughout the design, development, and evaluation of this project. I greatly appreciate the academic foundation provided by the lecturers and teaching staff of the BSc Computer Science programme, whose instruction in software engineering, web architecture, databases, and human-computer interaction made this work possible. Finally, I am deeply thankful to my family and friends for their encouragement and patience throughout my studies.

---

## Table of Contents

1. **Chapter 1: Introduction**
   - 1.1 Background and Context
   - 1.2 Problem Statement
   - 1.3 Aim and Objectives
   - 1.4 Scope, Evolution, and Deliverables
   - 1.5 Project Significance
2. **Chapter 2: Literature Review**
   - 2.1 Introduction
   - 2.2 Remote and Hybrid Working Context
   - 2.3 Measuring Productivity and Work Outcomes
   - 2.4 Electronic Monitoring: Benefits and Risks
   - 2.5 Ethical Monitoring, Privacy, and Security
   - 2.6 Functional Requirements for the Proposed Application
   - 2.7 Review of the Implemented Web Technology Stack
   - 2.8 Responsive Design, Accessibility, and Performance
   - 2.9 Testing, Documentation, and Evaluation
   - 2.10 Research Gap and Chapter Summary
3. **Chapter 3: Methodology**
   - 3.1 Research Approach and Design (Design Science Research)
   - 3.2 Requirements Collection, Personas, and Prioritisation
   - 3.3 Iterative Development Process and Quality Planning
   - 3.4 System Architecture and Multi-Tenant Data Design
   - 3.5 Visual-First Dashboard and Truthful Productivity Measurement
   - 3.6 Privacy, Ethics, and Security Controls
   - 3.7 Accessibility, Responsiveness, and Performance Engineering
   - 3.8 Verification and Evaluation Strategy
   - 3.9 Chapter Summary
4. **Chapter 4: Implementation and Results**
   - 4.1 Codebase Architecture and Progression from Earlier Prototype
   - 4.2 Authentication, Multi-Tenant Provisioning, and Role-Based Access (`01_login.png`)
   - 4.3 Visual-First Operations Overview and Contextual In-App Guide (`02_overview.png`, `03_how_to_guide.png`)
   - 4.4 Intake Pipeline, Portfolio Delivery, and Project Workspace (`04_portfolio.png`, `05_projects_timeline.png`, `07_project_workspace.png`)
   - 4.5 Capacity Grid and Isolated Draft Scenario Planning (`06_capacity_scenario.png`)
   - 4.6 Worker Home, Reload-Persistent Timer, and Weekly Timesheet Approvals (`08_my_work_timer.png`, `09_timesheets_approvals.png`)
   - 4.7 Commercial Finance, Truthful Cohort Reporting, and Client Portal (`10_finance_margins.png`, `11_reports_truthful.png`, `12_client_portal.png`)
   - 4.8 User Profile Resolution, Privacy Transparency, and Administration (`13_profile.png`, `14_privacy.png`, `15_admin_audit.png`)
   - 4.9 Responsive Mobile Verification (`16_mobile_my_work.png`)
   - 4.10 Automated Build, Security, Concurrency, and Load Verification
   - 4.11 Evaluation Against the Project Objectives
   - 4.12 Chapter Summary
5. **Chapter 5: Discussion**
   - 5.1 Interpretation of Findings and Progression Across Iterations
   - 5.2 Meaningful Measurement, Capacity Transparency, and Worker Autonomy
   - 5.3 Privacy, Governance, and Organisational Trust
   - 5.4 Visual-First Usability, Guidance, and Inclusive Access
   - 5.5 Technical Assurance, Hybrid Persistence, and Security
   - 5.6 Updated Evidence Ladder, Contribution, and Limitations
6. **Chapter 6: Conclusion and Recommendations**
   - 6.1 Conclusion
   - 6.2 Achievement of Project Objectives
   - 6.3 Recommendations for Technical Deployment and Cloud Assurance
   - 6.4 Recommendations for Usability and Ethical Organisational Adoption
   - 6.5 Future Research and Final Remarks
7. **References**

---

## List of Figures (Latest Application Evidence)

| Figure | Description | Evidence File |
|---|---|---|
| **Figure 4.1** | WorkPulse Sign-In Interface with 6-Stage Workflow Diagram and One-Click Role Preview | [`01_login.png`](screenshots/01_login.png) |
| **Figure 4.2** | Operations Overview Dashboard with Radial Gauges, 40h Workload Bar Chart, and Work Health Donut | [`02_overview.png`](screenshots/02_overview.png) |
| **Figure 4.3** | Contextual In-App `? Guide` Modal Providing Role-Specific Steps, Try-It Prompts, and Visual Key | [`03_how_to_guide.png`](screenshots/03_how_to_guide.png) |
| **Figure 4.4** | Portfolio & Intake Funnel Showing Multi-Stage Request Triage and Project Conversion | [`04_portfolio.png`](screenshots/04_portfolio.png) |
| **Figure 4.5** | Projects Hub Timeline View Comparing Current Schedule Bars Against Baselines and Milestones | [`05_projects_timeline.png`](screenshots/05_projects_timeline.png) |
| **Figure 4.6** | Project Workspace (`HLN-201`) Showing 4 Hero Gauges and 6 Integrated Operational Tabs | [`07_project_workspace.png`](screenshots/07_project_workspace.png) |
| **Figure 4.7** | Flagship Capacity Planner with Isolated Draft Scenario Diff, Cost Impact, and Dependency Alerts | [`06_capacity_scenario.png`](screenshots/06_capacity_scenario.png) |
| **Figure 4.8** | Worker Home (`My Work`) with Active Reload-Persistent Timer Ring Synced to Global Header | [`08_my_work_timer.png`](screenshots/08_my_work_timer.png) |
| **Figure 4.9** | Timesheets & Approvals Reviewer Queue Showing Return-for-Correction and Approve & Lock Controls | [`09_timesheets_approvals.png`](screenshots/09_timesheets_approvals.png) |
| **Figure 4.10** | Commercial Finance Dashboard with Budget vs Cost/Margin Chart, Contract Mix Donut, and Derivation Ledger | [`10_finance_margins.png`](screenshots/10_finance_margins.png) |
| **Figure 4.11** | Portfolio Reports Distinguishing Tasks Completed in Period, Created-Cohort Rate, and Outstanding Work | [`11_reports_truthful.png`](screenshots/11_reports_truthful.png) |
| **Figure 4.12** | Client Guest Portal Enforcing Strict Published-Only Milestones, Updates, and Deliverables | [`12_client_portal.png`](screenshots/12_client_portal.png) |
| **Figure 4.13** | Resolved User Profile Interface Showing Populated Identity, Organisation, Role, Team, and PTO Controls | [`13_profile.png`](screenshots/13_profile.png) |
| **Figure 4.14** | Privacy & Ethical Operations Screen Disclosing Zero-Surveillance Guarantees and Tenant RLS Scope | [`14_privacy.png`](screenshots/14_privacy.png) |
| **Figure 4.15** | Workspace Administration Overview and Immutable Security Audit Log | [`15_admin_audit.png`](screenshots/15_admin_audit.png) |
| **Figure 4.16** | Responsive Mobile Viewport (`390x844`) of Worker Home Confirming Zero Horizontal Overflow | [`16_mobile_my_work.png`](screenshots/16_mobile_my_work.png) |

---

# Chapter 1: Introduction

## 1.1 Background and Context

The structural shift toward remote and hybrid working following the COVID-19 pandemic has permanently altered how organisations coordinate distributed teams and understand delivery progress. By mid-2023, 28% of paid working days among US workers aged 20–64 were worked from home (Barrero, Bloom and Davis, 2023), and European workplace studies confirm that hybrid arrangements across homes, offices, and third places have become an enduring norm (Cabrita and Eiffe, 2023). While remote work expands flexibility and talent access, it reduces casual physical visibility into workload bottlenecks, task blockers, and schedule risks.

Many organisations responded to this visibility gap by adopting electronic employee monitoring tools that log keystrokes, capture periodic screenshots, track active windows, or monitor webcam presence. However, empirical evidence consistently questions both the effectiveness and the human cost of invasive monitoring. In a meta-analysis of 70 independent samples, Siegel, König and Lazar (2022) found that electronic monitoring correlated with higher employee stress and lower job satisfaction, without producing a reliable improvement in performance. This tension—between legitimate organisational coordination needs and employee autonomy, privacy, and trust—forms the foundation of the WorkPulse project.

## 1.2 Problem Statement

Despite the wide availability of workplace tracking software, a persistent disconnect exists between what surveillance-oriented tools measure and what teams actually need to deliver work reliably. Gibbs, Mengel and Siemroth (2023) observed among more than 10,000 IT professionals that remote working hours rose while measured output declined slightly, demonstrating that raw hours logged cannot be equated with productivity. Relying on uncontextualised activity counts risks penalising complex problem-solving, misinterpreting idle periods, and encouraging performative "busywork."

Furthermore, opaque monitoring creates regulatory and relational risk. Under UK data protection guidance, workplace monitoring must have a lawful basis, remain necessary and proportionate, and be transparently communicated to workers; employers generally cannot rely on employee consent as a lawful basis due to the workplace power imbalance (Information Commissioner's Office, 2026a; 2026b). Organisations therefore need a web-based operational platform that connects project intake, delivery tasks, realistic capacity planning, voluntary time logging, timesheet review, and transparent reporting—while explicitly rejecting covert surveillance and hidden employee scoring.

## 1.3 Aim and Objectives

### 1.3.1 Aim

The aim of this project is to design, develop, and rigorously verify **WorkPulse**, a transparent, privacy-by-design remote work productivity monitoring and work operations web application that enables distributed teams and managers to coordinate tasks, capacity, voluntary time tracking, and truthful delivery reporting without intrusive surveillance (Bhave, 2025).

### 1.3.2 Objectives

1. **Secure Authentication and Role-Based Access Control:** Implement secure sign-up, sign-in, authorised invitation acceptance, password recovery, session management, multi-tenant workspace isolation, and role-scoped permissions.
2. **Intuitive, Visual-First Dashboard and Truthful Reporting:** Deliver an easy-to-understand visual dashboard and reporting suite that separates logged hours from task outcomes, displays explicit denominators and cohort definitions, and supports drill-down inspection and CSV export.
3. **Voluntary Time Tracking, Task Delivery, and Operational Workflows:** Implement reload-persistent, user-initiated time tracking (start, pause, resume, stop), manual missed-time entry with audit history, weekly timesheet approval and locking, complete task/milestone/blocker management, and capacity/scenario planning.
4. **Structured Persistence and Near-Real-Time Updates:** Design a relational PostgreSQL schema with Row Level Security (RLS) policies and Realtime publication for Supabase, paired with an immediately verifiable persistent local engine featuring live cross-tab synchronization so state changes propagate without manual reloads.
5. **Responsive and Accessible Cross-Device Design:** Ensure clean, uncluttered usability across desktop and mobile viewports with keyboard-accessible controls, semantic labels, color-independent status indicators, and embedded contextual guidance.

## 1.4 Scope, Evolution, and Deliverables

An earlier interim prototype of WorkPulse demonstrated four static desktop views (an empty dashboard showing `0.0` hours and `0` tasks, an empty read-only task list, an unpopulated user profile, and a text-only privacy notice), leaving authentication, task CRUD, time tracking, RBAC boundaries, and mobile responsiveness unverified. Building directly upon those identified deficiencies, the completed codebase delivers a full commercial-grade work operations platform comprising:

- **18 interactive screens** spanning Operations Overview, Portfolio & Intake, Projects Hub (Cards/Board/Timeline/List), 6-tab Project Workspace, Capacity & Draft Scenario Planner, Worker Home (`My Work`), Weekly Timesheets & Reviewer Queue, Commercial Finance P&L, Truthful Portfolio Reports, Published-Only Client Portal, Workspace Administration & Audit Log, Inbox, Profile & Time Off, Privacy & Ethical Operations, and full Auth flows (`/login`, `/signup`, `/accept-invite`, `/forgot-password`).
- **Visual-first design and onboarding:** Custom geometric SVG brand identity, an interactive 6-stage WorkPulse Flow diagram, radial KPI gauges, Recharts bar and donut visualisations, and a contextual `? Guide` modal on every page.
- **Database and domain architecture:** Environment-configured Supabase client (`.env.example`), additive multi-tenant PostgreSQL schema with 7-role RLS policies and immutable approved-timesheet triggers (`supabase/migrations/002_workpulse_commercial_platform.sql`), representative two-organisation seed data (`Northstar Digital` and `Meridian Advisory`), and a live cross-tab persistent store.
- **Reproducible verification and packaging:** Automated 8-suite acceptance/security/load test suite (`npm test`), one-click Windows local launcher (`Start-WorkPulse.bat`), demo credentials guide (`DEMO_CREDENTIALS.txt`), portable shippable ZIP package (`release/WorkPulse-Portable.zip`), and this updated Final Report with 16 live screenshots.

## 1.5 Project Significance

This project demonstrates end-to-end BSc Computer Science engineering across modern frontend architecture, TypeScript domain modelling, relational database security design, OWASP-informed negative access testing, visual UX engineering, and reproducible verification (Vo, 2022; Bhave, 2025). Beyond technical execution, WorkPulse contributes a concrete architectural counter-example to surveillance-heavy workplace software, illustrating how transparency, voluntary time capture, and explicit metric definitions can be embedded directly into the data model and interface (Information Commissioner's Office, 2026a).

---

# Chapter 2: Literature Review

## 2.1 Introduction

This chapter reviews empirical literature and engineering standards informing remote work coordination, productivity measurement, electronic monitoring psychology, data protection governance, and modern web architecture. Self-Determination Theory (SDT) explains work motivation through three core psychological needs: autonomy, competence, and relatedness (Gagné et al., 2022). Translated into WorkPulse design propositions, *autonomy* maps to user-initiated time tracking and manual correction rights, *competence* maps to clear visual progress indicators and honest denominators, and *relatedness* maps to shared team schedules, blockers, and transparent client updates. These propositions guide system design rather than acting as pre-assumed empirical outcomes.

## 2.2 Remote and Hybrid Working Context

### 2.2.1 Changing Work Arrangements

Hybrid work spans homes, central offices, and mobile locations across differing time zones and devices (Cabrita and Eiffe, 2023). Barrero, Bloom and Davis (2023) show that remote arrangements remain structurally embedded in knowledge work, reinforcing the need for browser-accessible coordination tools centred on explicit deliverables and shared schedules rather than physical presence.

### 2.2.2 Productivity, Retention, and Wellbeing

In a randomised controlled trial of 1,612 technology employees, Bloom, Han and Liang (2024) demonstrated that hybrid work improved job satisfaction and reduced attrition by one-third without harming performance ratings. Concurrently, the International Labour Organization (ILO) and World Health Organization (WHO) (2022) emphasise that healthy telework requires clear workload boundaries, rest protection, and ergonomic clarity. WorkPulse reflects this principle by surfacing overallocations (hours exceeding a 40-hour weekly capacity line) as a *staffing rebalance risk* for delivery leads rather than rewarding excessive overtime.

## 2.3 Measuring Productivity and Work Outcomes

### 2.3.1 Activity Metrics Versus Meaningful Results

Gibbs, Mengel and Siemroth (2023) define labour productivity as output per hour worked, demonstrating that longer hours during remote transitions did not equate to higher output. Similarly, Job Demands–Resources (JD–R) theory explains how clear task prioritisation and realistic resources support performance and wellbeing, whereas excessive monitoring acts as an additional job demand (Bakker, Demerouti and Sanz-Vergel, 2023). WorkPulse therefore strictly separates effort inputs (estimated hours, logged hours, approved hours) from delivery outcomes (milestones met, tasks completed in period, created-cohort completion rate, and active blockers) and refuses to collapse them into a hidden employee score.

### 2.3.2 Dashboard Design and Interpretability

A systematic review of 144 dashboards by Bach et al. (2023) identifies design patterns balancing overview clarity, visual density, filtering, and drill-down inspection. Effective operational dashboards cluster related metrics, expose explicit filters, and link summary KPIs directly to underlying records. Furthermore, an adapted UTAUT meta-analysis of digital HR technology confirms that perceived usefulness, ease of use, and facilitating conditions drive user acceptance (Theres and Strohmeier, 2024).

## 2.4 Electronic Monitoring: Benefits and Risks

### 2.4.1 Digital Surveillance and Measurement Limits

Grisold et al. (2024) observe that digital traces captured by surveillance tools offer only fragmented representations of complex knowledge work. Capturing screenshots or keystrokes generates invasive data volume without measuring analytical depth, code quality, or collaboration. Stakeholder reviews similarly reveal sharp divergence between perceived visibility benefits and documented morale, stress, and measurement validity harms.

### 2.4.2 Trust, Autonomy, and Psychological Effects

Across 94 independent samples, Ravid et al. (2023) found no evidence that electronic performance monitoring improves overall performance, while documenting significantly increased stress and more favourable attitudes only when monitoring was transparent and low in invasiveness. Brinson et al. (2024) linked invasive monitoring to psychological reactance and privacy concerns, mitigated partly by employer trust. Glavin, Bierman and Schieman (2024), studying 3,508 Canadian workers, linked perceived surveillance to psychological distress and lower job satisfaction via heightened job pressure and reduced autonomy. These findings directly motivate WorkPulse's explicit zero-surveillance architecture and visible Privacy & Ethical Operations policy.

## 2.5 Ethical Monitoring, Privacy, and Security

### 2.5.1 Transparency, Necessity, and Data Minimisation

UK ICO guidance mandates that worker monitoring be lawful, fair, proportionate, minimised to stated operational purposes, and transparently disclosed regarding what data is collected, why, who accesses it, and how long it is retained (Information Commissioner's Office, 2026a; 2026b). WorkPulse operationalises data minimisation by recording only project tasks, capacity allocations, voluntary time entries, and audit metadata—explicitly excluding screen, keystroke, and webcam capture.

### 2.5.2 Information-Security Governance

ISO/IEC 27001:2022 establishes confidentiality, integrity, and availability controls for sensitive operational records (International Organization for Standardization, 2022), while NIST CSF 2.0 structures proportionate risk identification, protection, and response (National Institute of Standards and Technology, 2024). Because work logs and rate cards constitute sensitive personal and commercial records, access control must be enforced at the policy and database layers rather than merely hiding interface buttons.

## 2.6 Functional Requirements for the Proposed Application

### 2.6.1 Secure Sign-Up, Login, and Role-Based Access

Modern authentication guidance emphasises robust session lifecycle management and server-side authorisation (NIST, 2025; Sridharan, 2025). Earlier prototype flaws—such as allowing unauthenticated users to self-select "Manager" during sign-up—violate least-privilege principles. WorkPulse resolves this by provisioning new sign-ups into their own isolated organisation as `org_owner` and moving all team member additions into administrator-issued, token-validated invitations with expiration and revocation controls.

### 2.6.2 Dashboard, Time Tracking, and Near-Real-Time Persistence

Operational software must pair glanceable reporting with drill-down inspection (Setlur et al., 2024), explicit start/pause/resume/stop timers resilient to browser reloads, manual missed-time corrections with reason trails, and relational persistence backed by PostgreSQL 17 capabilities and authorised realtime channels (PostgreSQL Global Development Group, 2024; Cabaço, 2024; Harmer and Copplestone, 2026).

## 2.7 Review of the Implemented Web Technology Stack

While recent industry releases document emerging capabilities in React 19 (The React Team, 2024), Tailwind CSS v4 (Wathan, 2025), Vite 7 (Vite, 2025), and Vitest 3 (Vitest, 2025), the implemented WorkPulse codebase intentionally standardises on mature, production-stable versions verified in `package.json`:

| Layer | Installed Package & Version | Role in WorkPulse |
|---|---|---|
| **UI Framework** | `react` `18.3.1`, `react-dom` `18.3.1`, `typescript` `5.6.2` | Strictly typed component architecture with route-level lazy splitting |
| **Build Tooling** | `vite` `5.4.8` (resolved `5.4.21`) | Sub-second dev HMR and optimised production asset bundling |
| **Styling & Primitives** | `tailwindcss` `3.4.13`, `@radix-ui/react-dialog` `1.1.2`, `lucide-react` `0.446.0` | Responsive utility layout, accessible modals, custom SVG + icon system |
| **Data & Visualisation** | `@tanstack/react-query` `5.59.0`, `recharts` `2.13.0`, `date-fns` `3.6.0` | Cached reactive queries, responsive bar/donut charts, calendar/week math |
| **Forms & Validation** | `react-hook-form` `7.53.0`, `zod` `3.23.8`, `sonner` `1.5.0` | Schema-validated forms and non-blocking toast feedback |
| **Backend & Sync** | `@supabase/supabase-js` `2.45.0` + `localStorage`/`BroadcastChannel` | Environment-configured Supabase PostgreSQL client + zero-config local engine |
| **Automated Testing** | Node.js `node:test` + Vite `esbuild` (`scripts/run-tests.mjs`) | Fast, zero-dependency TypeScript domain, security, and load verification |

## 2.8 Responsive Design, Accessibility, and Performance

WCAG 2.2 and ISO 9241-171:2025 require keyboard operability, visible focus states, semantic labels, sufficient contrast, and status communication independent of colour alone (International Organization for Standardization, 2025a). WebAIM (2025) notes that automated checks alone cannot guarantee conformance; manual layout and keyboard inspections remain essential. Performance responsiveness—highlighted by Google's Interaction to Next Paint (INP) Core Web Vital (Wagner, 2024; Zigisova and Akrap, 2024)—is addressed through route-level code splitting, memoised domain selectors, and instant optimistic feedback with safe rollback on error.

## 2.9 Testing, Documentation, and Evaluation

ISTQB Foundation v4.0 (2023) advocates lifecycle-integrated test design, defect tracking, and explicit pass/fail reporting. From a security standpoint, OWASP API Security Top 10 (2023) identifies Broken Object-Level Authorisation (BOLA) and Broken Authentication as critical risks, requiring negative tests proving that one user or organisation cannot read, modify, or export another tenant's records.

## 2.10 Research Gap and Chapter Summary

Literature reveals a clear gap between invasive workplace surveillance platforms and lightweight task trackers lacking operational capacity, financial transparency, and enforced data boundaries. WorkPulse addresses this gap through an integrated, visual-first, zero-surveillance architecture verified through automated security/domain tests and live cross-viewport browser evidence.

---

# Chapter 3: Methodology

## 3.1 Research Approach and Design

This project adopts **Design Science Research (DSR)**, balancing engineering rigour with practical organisational relevance through iterative cycles of problem framing, artefact construction, and pre-defined evaluation (Gregor and Zwikael, 2024; Baskerville, Pries-Heje and Venable, 2026). Consistent with DSR discipline, evaluation claims are strictly bounded to what was actually executed: software architecture, functional correctness, role/tenant security enforcement, representative-volume performance, and responsive usability—without claiming unproven workplace productivity gains in the absence of a live organisational field trial.

## 3.2 Requirements Collection, Personas, and Prioritisation

Expanding beyond the initial two-role concept (Worker and Manager) to reflect real agency and consultancy operations (Tizard, Rietz and Blincoe, 2024; Arcia et al., 2024), WorkPulse models **seven distinct operational roles** across two isolated seeded organisations (`Northstar Digital` and `Meridian Advisory`):

| Role | Primary Operational Responsibilities | Data & Permission Scope |
|---|---|---|
| **Org Owner** (`org_owner`) | Full workspace governance, settings, billing/financial visibility | Full read/write within own organisation |
| **Admin** (`admin`) | Member directory, authorised invitations, teams, holidays, audit log | Admin & operational access within own organisation |
| **Delivery Lead** (`delivery_lead`) | Intake triage, portfolio health, capacity rebalancing, draft scenarios | Cross-project planning, scenario publish, financial P&L |
| **Project Manager** (`project_manager`) | Project delivery, milestones, task assignment, timesheet approval | Project CRUD, reviewer queue (approve/return/lock) |
| **Worker** (`worker`) | Executing assigned work items, flagging blockers, voluntary timer, weekly timesheets | Own time entries & timesheets; read-only team capacity; **no financial rates** |
| **Finance Reviewer** (`finance_reviewer`) | Budget vs actuals, cost/bill rate cards, margin derivation, CSV exports | Financial ledgers & approved time exports; read-only delivery |
| **Client Guest** (`client_guest`) | Viewing explicitly published project milestones, updates, deliverables | **Strictly published records for own client only**; zero internal rates/notes |

## 3.3 Iterative Development Process and Quality Planning

Development proceeded in tightly verified vertical increments aligned with DORA small-batch practices (Harvey and DeBellis, 2024) and ISO/IEC 25010:2023 quality attributes (functional suitability, performance efficiency, usability, reliability, security, and maintainability) (International Organization for Standardization, 2023):

1. **Increment 1 — Security & Schema Foundation:** Removed hardcoded Supabase keys, added `.env.example`, authored multi-tenant PostgreSQL migration (`002_workpulse_commercial_platform.sql`), and implemented pure domain RBAC/tenant guards (`permissions.ts`).
2. **Increment 2 — Core Operational Engines:** Built pure, unit-testable engines for capacity/scenario planning (`capacity.ts`), reload-persistent timers & timesheet state machines (`timesheets.ts`), fixed-fee/T&M financials (`financials.ts`), and truthful cohort reporting (`reporting.ts`).
3. **Increment 3 — Visual-First Redesign & Brand Identity:** Redesigned all 18 screens to eliminate text-heavy walls, introducing custom SVG logos/icons (`BrandIcons.tsx`), interactive 6-stage flow diagrams, radial KPI gauges, Recharts visualisations (`VisualPrimitives.tsx`), and the contextual `? Guide` system (`PageGuide.tsx`).
4. **Increment 4 — Automated & Live Browser Assurance:** Executed 8 automated acceptance/security/load test suites, multi-persona desktop (`1280x800`) and mobile (`390x844`) browser walkthroughs, fixed all discovered UI/overflow/key warnings, and packaged a 1-click portable distribution.

## 3.4 System Architecture and Multi-Tenant Data Design

WorkPulse implements a clean layered architecture:
- **Presentation Layer (`src/pages/`, `src/components/`):** 18 lazy-loaded React pages consuming reusable visual, status, brand, and guide components.
- **State & Sync Layer (`src/context/AuthContext.tsx`, `src/hooks/useWorkspaceData.ts`):** React Query cache integrated with both Supabase Realtime channels (`postgres_changes` for cloud mode) and browser `BroadcastChannel` + `storage` events (for instant cross-tab updates in local mode).
- **Pure Domain Policy Layer (`src/lib/domain/`):** Deterministic TypeScript modules enforcing RBAC, tenant isolation, client-guest redaction, capacity math, scenario diffs, timesheet lock rules, and truthful cohort calculations.
- **Persistence & Database Layer (`src/lib/backend/`, `supabase/migrations/`):** Relational schema covering 20+ core entities (`organizations`, `workspaces`, `teams`, `organization_members`, `invitations`, `clients`, `portfolios`, `intake_requests`, `projects`, `milestones`, `tasks`, `allocations`, `capacity_scenarios`, `scenario_allocations`, `active_timers`, `time_entries`, `timesheets`, `rate_cards`, `status_updates`, `audit_logs`, `notifications`) enforced by PostgreSQL RLS policies (`002_workpulse_commercial_platform.sql`) and mirrored in `workpulseStore.ts` with optimistic concurrency revision checks (`rev`) and idempotency keys.

## 3.5 Visual-First Dashboard and Truthful Productivity Measurement

To satisfy Setlur et al. (2024) and Nasir, Mat Surin and Ahmad (2024) without misrepresenting effort as productivity, WorkPulse fixed a key analytical defect present in the original prototype (which labelled tasks *created* in a period as "Tasks completed"). The reporting engine (`src/lib/domain/reporting.ts`) now computes three strictly distinct metrics with transparent denominators and clickable drill-down drawers:
- **Tasks Completed in Period:** Count of tasks whose `completed_at` timestamp falls inside `[startDate, endDate]`.
- **Created-Cohort Completion Rate:** Tasks created during `[startDate, endDate]` that are now completed, displayed explicitly as `completed / total` (and gracefully rendering `N/A` rather than a misleading `0%` when the denominator is zero).
- **Outstanding & Overdue as of End Date:** Open tasks remaining active on `endDate`, separating total open workload from past-due items.

## 3.6 Privacy, Ethics, and Security Controls

Guided by ISO/IEC 27701:2025, CISA Secure-by-Design (2023), ENISA (2025), and OWASP API Security Top 10 (2023), WorkPulse enforces:
- **Zero-Surveillance Boundary:** No screenshot APIs, no keyboard/mouse event listeners for activity scoring, no webcam access, and no algorithmic worker rankings exist anywhere in the codebase.
- **Tenant & Role Enforcement:** Every read/write operation validates `organization_id` matching (`TenantIsolationError`), role authorization (`PermissionDeniedError`), and client-visibility filtering (`client_visible = true` and `published_to_client = true`).
- **Immutable Financial/Time Integrity:** Once a weekly timesheet transitions to `approved`, both the PostgreSQL trigger (`prevent_approved_time_entry_mutation`) and domain layer block silent edits until formally reopened by an authorised reviewer with an audit trail entry.
- **Controlled Failure & Concurrency Handling:** Optimistic revision checks reject stale concurrent edits with `ConflictError (409)`, idempotency keys prevent double-logged time entries on retries, and Admin Diagnostics includes a controllable 503 failure simulation switch to test UI error resilience.

## 3.7 Accessibility, Responsiveness, and Performance Engineering

Layouts are structured with CSS Grid/Flexbox (`min-w-0`, `overflow-x-hidden`, responsive drawers) to adapt cleanly from `1280x800` desktop monitors down to `390x844` mobile screens. Status indicators pair icons, text labels, and hatch patterns (for PTO/holidays and overallocations) so critical signals never rely on colour alone. Every interactive route includes keyboard-accessible controls (including the Capacity Inspector side panel for keyboard-driven reassignments without requiring drag-and-drop).

## 3.8 Verification and Evaluation Strategy

Verification combines three reproducible layers (ISTQB, 2023; OWASP Foundation, 2025):
1. **Static & Build Verification:** Strict TypeScript compilation (`tsc --noEmit`) and production bundle build (`vite build`).
2. **Automated Domain, Security & Volume Tests (`npm test`):** 8 end-to-end test suites verifying multi-tenant isolation, invalid/expired invitations, intake-to-project conversion, isolated draft scenario publishing, reload-persistent timers, timesheet return/approve/lock loops, truthful reporting & client redaction, negative OWASP BOLA/RBAC checks, simulated 503 failures, 409 optimistic conflicts, and a 50-project / 1,200-time-entry load benchmark.
3. **Live Browser Visual & Journey Verification:** Multi-persona desktop (`1280x800`) and mobile (`390x844`) execution verifying zero console errors, complete chart rendering, populated identity fields, live timer synchronization, and zero mobile horizontal overflow.

## 3.9 Chapter Summary

This methodology links DSR principles, ethical monitoring literature, multi-tenant database engineering, and reproducible automated plus live-browser verification—providing an objective basis for the results presented in Chapter 4.

---

# Chapter 4: Implementation and Results

## 4.1 Codebase Architecture and Progression from Earlier Prototype

A direct comparison between the earlier four-screen prototype documented in preliminary drafts and the completed WorkPulse repository demonstrates substantial engineering advancement across every project objective:

| Area | Earlier 4-Screen Draft Prototype | Current Implemented & Verified Codebase |
|---|---|---|
| **Authentication & Roles** | Unverified; signup allowed self-selecting Manager role; hardcoded Supabase URL/key | Isolated-org Signup (`org_owner`), authorised token Invitations (with expiry/revocation), Login, Forgot Password, 7-role RBAC, `.env.example` |
| **User Profile** | Broken/blank `Email`, `Role`, and `Team: Not assigned` fields | Fully populated Profile Hero (`Full Name`, `Email`, `Role`, `Org`, `Team`, `40h/wk` ring) + Planned PTO synced to Capacity Planner |
| **Task & Project Delivery** | Single empty read-only task list (`0` tasks) | Full Portfolio Intake funnel, Projects (Cards/Board/Timeline/List), 6-tab Project Workspace (Tasks, Subtasks, Blockers, Milestones, Risks, Updates) |
| **Time Tracking** | Timer stored only in volatile React page state; no manual missed-time workflow | Reload-persistent timer synced to global header pill, duplicate-timer lock, manual missed-time entry, audited correction history, weekly approval/lock |
| **Capacity & Finance** | Not present | Flagship Capacity Grid with overallocation alerts, Draft Scenario sandbox & atomic publish, Fixed-Fee & T&M Finance P&L with formula derivation |
| **Reporting Accuracy** | Confused created-in-period tasks with completed tasks; `0%` on zero denominator | Truthful separation of Completed in Period, Created-Cohort Rate (explicit denominator / `N/A`), Outstanding & Overdue, drill-down modal, CSV export |
| **Client & Tenant Isolation** | Unverified single-tenant mockup | Two isolated orgs (`Northstar Digital` vs `Meridian Advisory`) + Published-Only Client Portal verified by automated OWASP BOLA/RBAC tests |
| **Usability & Guidance** | Plain text layout, desktop-only, unverified mobile | Visual-first UI across all 18 screens, custom SVG logos/icons, contextual `? Guide` modal on every page, verified `390x844` mobile layout (`0px` overflow) |

The completed repository comprises **47 TypeScript/TSX source files (13,656 lines)**, **18 pages**, **14 shared visual/navigation/guide components**, **5 pure domain modules**, and **4 SQL migration/seed files (781 lines)**.

## 4.2 Authentication, Multi-Tenant Provisioning, and Role-Based Access

Figure 4.1 presents the redesigned `/login` interface. In addition to standard email/password authentication, password recovery (`/forgot-password`), isolated new-workspace signup (`/signup`), and authorised invitation acceptance (`/accept-invite`), the screen visually introduces the 6-stage WorkPulse Flow and displays honest architecture badges (`Zero Surveillance` and `Local Persistent Engine`). One-click role preview cards allow evaluators to inspect all seven permission levels across two isolated organisations (`Northstar Digital` and `Meridian Advisory`) without leaving any unauthenticated privilege escalation path.

![Figure 4.1: WorkPulse Sign-In Interface with 6-Stage Workflow Diagram and One-Click Role Preview](screenshots/01_login.png)  
*Figure 4.1: WorkPulse Sign-In screen (`http://127.0.0.1:5174/login`) featuring custom geometric SVG branding, 6-stage operational flow overview, email/password authentication, workspace/invite links, and multi-tenant role preview cards.*

## 4.3 Visual-First Operations Overview and Contextual In-App Guide

Figure 4.2 shows the Operations Overview (`/`) signed in as Delivery Lead **Jordan Blake (`Northstar Digital`)**. Replacing text-heavy tables and empty zero-state boxes, the screen presents:
- An interactive **6-Stage WorkPulse Flow** strip (`1. Intake -> 2. Projects -> 3. Capacity -> 4. Time -> 5. Finance -> 6. Client`) with live badge counters and direct navigation links.
- Four **Radial KPI Gauges**: Active Portfolio (`71% healthy · 7 projects`), This Week Load (`48% load · +92h over · 4 unstaffed items`), Completed This Week (`2 done · 10% cohort · 12 still open`), and Forecast Margin (`85% margin · $486,174 of $569,000`).
- **Team Workload vs 40h Capacity** bar chart visually highlighting Wes Carter's red overallocation bar (`52h` vs `40h cap`) alongside available capacity on Elena Rostova (`16h`), paired with the **Work Health Breakdown** donut chart (`3 Completed`, `5 In Progress`, `6 To Do`, `1 Blocked`) and clickable **Needs Attention** exception links.

![Figure 4.2: Operations Overview Dashboard with Radial Gauges, 40h Workload Bar Chart, and Work Health Donut](screenshots/02_overview.png)  
*Figure 4.2: Operations Overview (`/`) for Delivery Lead Jordan Blake demonstrating populated portfolio gauges, 40-hour team workload visualization, work health breakdown, and actionable bottleneck queue.*

To ensure first-time users can understand every workflow effortlessly, Figure 4.3 demonstrates the contextual **`? Guide`** modal accessible from the top header (and dismissible page hint strip) on every route. The modal adapts automatically to the current screen, displaying relevant roles, three numbered step-by-step instructions with concrete "Try it" prompts, a colour-and-icon Visual Key, and a second **Full Tour & Roles** tab.

![Figure 4.3: Contextual In-App Guide Modal](screenshots/03_how_to_guide.png)  
*Figure 4.3: Contextual `? Guide` modal opened on Operations Overview, providing role context, three actionable steps with Try-It guidance, a visual status legend, and a full 6-step platform tour.*

## 4.4 Intake Pipeline, Portfolio Delivery, and Project Workspace

Figure 4.4 illustrates `/portfolio`, where incoming work requests progress visually through a 4-stage interactive funnel (`1. New -> 2. Triaging -> 3. Approved -> 4. Converted`). Converting an approved request automatically generates a project with baseline dates, template milestones, and initial delivery tasks—preventing unstaffed shadow projects.

![Figure 4.4: Portfolio and Intake Funnel](screenshots/04_portfolio.png)  
*Figure 4.4: Portfolio & Intake (`/portfolio`) showing pipeline value ($122,000 across 2 open requests), client/portfolio counts, 4-stage clickable funnel, and priority-accented intake cards.*

Figure 4.5 displays the **Projects Hub (`/projects`)** in **Timeline** mode (alongside Cards, Board, and List views over the exact same project records). Horizontal schedule bars compare current projected dates against dashed baseline envelopes, with diamond milestone markers colour- and icon-coded for completed, on-track, and at-risk gates.

![Figure 4.5: Projects Hub Timeline View](screenshots/05_projects_timeline.png)  
*Figure 4.5: Projects Hub Timeline view (`/projects`) showing saved filter presets, current schedule bars versus baseline envelopes, and diamond milestone markers across 7 active projects.*

Clicking any project opens its integrated **6-tab Project Workspace** (Figure 4.6 — `HLN-201 Helion Grid Portal Modernization`), unifying Delivery (List/Board), Schedule & Milestones, Team & Allocations, Time, Budget & Margin, and Activity, Risks & Client Updates beneath four summary gauges and a `Client Portal: ON` publishing indicator.

![Figure 4.6: Project Workspace for HLN-201](screenshots/07_project_workspace.png)  
*Figure 4.6: Six-tab Project Workspace (`/projects/proj-helion-grid`) showing Delivery Kanban board with priority/status pills, assignee avatars, progress bars, and top-level health gauges.*

## 4.5 Capacity Grid and Isolated Draft Scenario Planning

Figure 4.7 presents WorkPulse's flagship **Capacity & Scenario Planner (`/capacity`)**. Delivery leads view weekly availability across teams and projects, detect overallocations (`>100%`), spot dependency conflicts (`Milestone "Clinical Pilot Telemetry Go-Live" is scheduled before predecessor "HIPAA Gateway Penetration Test"`), and create isolated **Draft Scenarios**. In the captured state (`Q1 Rebalance: Shift Veridian API to Elena`), the scenario banner quantifies exact projected deltas—reducing overallocated hours by `-76h` (`16h` vs `92h live`), unstaffed placeholders from `64h` to `24h`, and forecast delivery cost by `-$18,004`—while keeping the live schedule completely untouched until the lead clicks **Publish Scenario to Live Plan**. All edits are fully operable via the keyboard-accessible right-hand Inspector drawer.

![Figure 4.7: Flagship Capacity Planner with Draft Scenario Diff](screenshots/06_capacity_scenario.png)  
*Figure 4.7: Capacity & Scenario Planner (`/capacity`) displaying isolated Draft Scenario comparison banner, schedule/cost impact deltas, dependency conflict alert, rolling weekly grid, and Inspector/Scenarios side panel.*

## 4.6 Worker Home, Reload-Persistent Timer, and Weekly Timesheet Approvals

Figure 4.8 captures **Worker Home (`/my-work`)** for Staff Engineer **Wes Carter**. Crucially, the voluntary, self-initiated timer is persisted immediately to storage on start/pause/resume and synchronised to the global header pill (`HLN-454 00:00:02`), surviving full page reloads and route transitions while blocking concurrent duplicate timers. Workers can also log missed time manually (`+ Log Missed Time`), update assigned work item statuses, flag blockers for their project manager, view their published weekly schedule, and submit their weekly timesheet (`10.5h / 40h` radial gauge).

![Figure 4.8: Worker Home with Active Reload-Persistent Timer](screenshots/08_my_work_timer.png)  
*Figure 4.8: Worker Home (`/my-work`) for Wes Carter showing an active reload-persistent timer ring synced with the top navigation bar, weekly timesheet progress ring, assigned tasks, and published allocations.*

Figure 4.9 shows **Timesheets & Approvals (`/timesheets`)** viewed by Project Manager **Maya Chen** in the `Reviewer Queue (1 pending)` tab. Reviewers inspect submitted entries (`Elena Rostova · 15.50h`), can return a timesheet with a mandatory review note for worker correction (preserving full revision history), or click **Approve & Lock**—immediately sealing approved entries (`Approved (Locked)`) against silent alteration.

![Figure 4.9: Timesheets and Reviewer Approval Queue](screenshots/09_timesheets_approvals.png)  
*Figure 4.9: Timesheets & Approvals (`/timesheets`) for Project Manager Maya Chen displaying pending weekly submission review, Return for Correction / Approve & Lock workflow, and locked historical timesheets.*

## 4.7 Commercial Finance, Truthful Cohort Reporting, and Client Portal

Figure 4.10 displays **Commercial Finance (`/finance`)** viewed by Finance Reviewer **Sophia Patel** (strictly hidden from Workers and Client Guests). Four radial gauges separate Contract Budget (`$569,000`), Approved Cost (`$3,350` from locked entries), Billable Approved (`$6,202`), and Forecast Margin (`$486,174 · 85%`), accompanied by a Recharts grouped bar chart (`Portfolio Budget vs Cost & Forecast Margin`), Contract Mix donut (`Fixed Fee $231,000`, `T&M $308,000`, `Internal $30,000`), interactive formula-derivation ledger rows, and finance-ready CSV exports.

![Figure 4.10: Commercial Finance Dashboard](screenshots/10_finance_margins.png)  
*Figure 4.10: Commercial Finance (`/finance`) for Finance Reviewer Sophia Patel illustrating budget vs approved cost/forecast margin comparison, contract model mix, expandable ledger derivations, and CSV exports.*

Figure 4.11 presents **Portfolio Reports (`/reports`)**, directly resolving the earlier prototype's cohort mislabelling defect. The four clickable top gauges clearly distinguish **Tasks Completed in Period** (`2`), **Created-Cohort Completion** (`10% · 1/10`), **Outstanding as of 2026-12-13** (`12 open · 5 overdue`), and **Approved vs Logged** (`0.0h / 10.5h`). Clicking any gauge opens a drill-down drawer showing the exact underlying records; saved report presets and RFC-4180 CSV exports operate over the active filters.

![Figure 4.11: Truthful Portfolio Reports](screenshots/11_reports_truthful.png)  
*Figure 4.11: Portfolio Reports (`/reports`) demonstrating explicit cohort separation, Milestone Health donut chart, baseline slip variance table, saved presets, and CSV export.*

Figure 4.12 verifies strict external access isolation in the **Client Delivery Portal (`/client-portal`)** signed in as Client Guest **Claire Vance (`Helion Energy`)**. Sidebar navigation collapses exclusively to `Client Portal`, `Profile`, and `Ethics`. Only explicitly published milestones (note that the internal milestone *"Internal Margin Checkpoint (Do Not Publish)"* visible in Figure 4.11 is completely absent here), published status updates, published deliverables, and approved billable hours (`16.0h`) are rendered—with zero visibility into internal cost rates, margins, capacity conflicts, or other clients.

![Figure 4.12: Published-Only Client Portal](screenshots/12_client_portal.png)  
*Figure 4.12: Client Delivery Portal (`/client-portal`) for Client Guest Claire Vance showing strictly published milestones, updates, deliverables, and approved billable hours with all internal/other-client data redacted.*

## 4.8 User Profile Resolution, Privacy Transparency, and Administration

Figure 4.13 directly resolves the empty-profile defect observed in the previous report. Wes Carter's `/profile` page clearly populates his identity (`Wes Carter`), job title (`Staff Engineer`), email (`wes.eng@northstar.work`), immutable role badge (`Worker`), organisation (`Northstar Digital`), team (`Product Engineering`), and `40h/wk` capacity ring—while allowing self-service name/time-zone updates and Planned Time Off entries that immediately deduct availability in the Capacity Planner.

![Figure 4.13: Populated User Profile and Planned Time Off](screenshots/13_profile.png)  
*Figure 4.13: User Profile (`/profile`) for Wes Carter confirming resolved identity, organisation, role, and team metadata alongside Planned Time Off controls.*

Figure 4.14 shows the redesigned **Privacy & Ethical Operations (`/privacy`)** screen, using four clear visual commitment cards (`No Screenshots`, `No Keystrokes`, `No Webcam / Gaze`, `No Spy Scores — Hours != productivity score`) and a concise tenant/RLS data-visibility matrix disclosing exactly who sees Timers & Time, Tasks & Milestones, Capacity Grid, and Cost & Bill Rates.

![Figure 4.14: Privacy and Ethical Operations](screenshots/14_privacy.png)  
*Figure 4.14: Privacy & Ethical Operations (`/privacy`) presenting zero-surveillance commitments and tenant/RLS visibility rules in a concise, scannable layout.*

Figure 4.15 captures **Workspace Administration (`/admin`)** for Admin **Priya Nair**, displaying Active Members (`10 / 10`), Pending Invites (`1`), Teams & Spaces (`3 teams · 1 ws`), honest Backend Mode (`LOCAL`), and the **Immutable Audit Log** recording sensitive mutations (`intake.converted`, `invitation.created`, `timesheet.approved`, `status_update.published_client`) with timestamps and actors.

![Figure 4.15: Workspace Administration and Immutable Audit Log](screenshots/15_admin_audit.png)  
*Figure 4.15: Workspace Administration (`/admin`) for Admin Priya Nair displaying governance KPIs and the immutable Audit Log tracking invitations, intake conversions, approvals, and client publishing events.*

## 4.9 Responsive Mobile Verification

Figure 4.16 verifies responsive behaviour on a narrow mobile viewport (`390x844`) for Worker Home (`/my-work`). The persistent desktop sidebar collapses into a compact slide-over navigation drawer, the persistent timer and weekly timesheet gauge stack vertically into touch-friendly single-column cards, and Playwright bounding-box checks confirm `html`, `body`, `main`, and `header` widths remain `375.2px <= 390px` with `0px` horizontal scroll shift and `0` console errors.

![Figure 4.16: Responsive Mobile Layout of Worker Home](screenshots/16_mobile_my_work.png)  
*Figure 4.16: Mobile viewport (`390x844`) capture of Worker Home (`/my-work`) verifying vertical card stacking, drawer navigation, touch-friendly timer controls, and zero horizontal overflow.*

## 4.10 Automated Build, Security, Concurrency, and Load Verification

All engineering verification commands were re-executed cleanly against the current codebase:

| Verification Command / Suite | Scope Exercised | Result | Timing |
|---|---|---|---|
| `npm run build` (`tsc --noEmit && vite build`) | Strict TypeScript check + production bundle across 2,668 modules | **PASS (`0` errors)** | `6.85s` |
| `npm test` — Suite 1 | Workspace provisioning, authorised invitations, multi-tenant isolation (`Northstar` vs `Meridian`) | **PASS** | `5.7ms` |
| `npm test` — Suite 2 | Intake-to-project conversion, milestone creation, contention & dependency conflict detection | **PASS** | `2.4ms` |
| `npm test` — Suite 3 | Isolated draft staffing scenario, delivery & cost delta calculation, atomic publish | **PASS** | `5.5ms` |
| `npm test` — Suite 4 | Reload-persistent timer, duplicate active-timer guard, manual entry & idempotent save | **PASS** | `4.3ms` |
| `npm test` — Suite 5 | Timesheet submit -> return -> audited correction -> approve & lock -> finance rollup | **PASS** | `17.0ms` |
| `npm test` — Suite 6 | Truthful reporting cohorts, zero-denominator handling, CSV export, Client Guest redaction | **PASS** | `1.3ms` |
| `npm test` — Suite 7 | Negative tests: expired/invalid invites, simulated 503 save error, optimistic 409 conflict, OWASP BOLA/RBAC denials | **PASS** | `1.8ms` |
| `npm test` — Suite 8 | Representative load benchmark (`50` projects, `600` tasks, `800` allocations, `1,200` time entries) | **PASS** | `4.4ms` |
| Live Browser Sweep (`1280x800` & `390x844`) | 16 screens across 6 personas, live timer tick, Recharts SVGs, `? Guide` modal, mobile overflow check | **PASS (`0` console errors)** | Verified live |

## 4.11 Evaluation Against the Project Objectives

| Objective | Previous Report Status | Current Real Project Status | Verification Evidence |
|---|---|---|---|
| **1. Secure Auth & Role-Based Access** | Unverified (blank profile, no login evidence) | **Implemented & Verified Locally** (SQL RLS ready for cloud) | `01_login.png`, `13_profile.png`, `15_admin_audit.png`, `npm test` Suites 1, 6, 7 |
| **2. Visual Dashboard & Truthful Reporting** | Partially shown (empty `0.0h` / `0` tasks; cohort bug) | **Implemented & Verified** | `02_overview.png`, `03_how_to_guide.png`, `10_finance_margins.png`, `11_reports_truthful.png`, Suite 6 |
| **3. Time Tracking & Task Completion** | Unverified (volatile state timer, empty task view) | **Implemented & Verified** | `04_portfolio.png`–`09_timesheets_approvals.png`, Suites 2, 3, 4, 5 |
| **4. Cloud Backend & Near-Real-Time Updates** | Conceptual only (hardcoded keys, unverified persistence) | **Hybrid Implemented** (PostgreSQL SQL/RLS authored; Local Engine + `BroadcastChannel` live sync verified; hosted cloud test pending credentials) | `supabase/migrations/002_workpulse_commercial_platform.sql`, `.env.example`, `workpulseStore.ts` |
| **5. Responsive & Accessible Across Devices** | Unverified (desktop captures only) | **Desktop & Mobile Verified** (`0px` overflow, keyboard inspector, color-independent badges; formal AT screen-reader audit recommended next) | `16_mobile_my_work.png`, WCAG/ARIA controls, `StatusPrimitives.tsx` |

## 4.12 Chapter Summary

This chapter has demonstrated that WorkPulse has progressed from an empty four-screen UI mockup to a fully operational, visually cohesive, multi-tenant work operations platform verified by zero-error builds, 8/8 passing automated acceptance/security/load suites, and 16 populated desktop and mobile screenshots.

---

# Chapter 5: Discussion

## 5.1 Interpretation of Findings and Progression Across Iterations

The transformation from the earlier four-screen prototype to the current 18-screen WorkPulse platform illustrates the practical value of iterative Design Science Research (Gregor and Zwikael, 2024). Earlier observations exposed concrete gaps—unpopulated user profiles, self-selected roles during signup, volatile page-state timers, cohort-mislabelling in reporting, and missing negative security tests. Rather than treating those findings as minor notes, each gap directly drove architectural remediation in the current codebase.

Consistent with remote-work heterogeneity noted by Hackney et al. (2022), Anakpo, Nqwayibana and Mishi (2023), and Hall et al. (2023), WorkPulse avoids presenting a single "ideal productivity score." Every summary card retains explicit context—for example, showing `2 done · 10% cohort · 12 still open` alongside `Approved 0.0h / 10.5h logged`—so managers interpret figures as coordination signals rather than automated judgements of individual effort.

## 5.2 Meaningful Measurement, Capacity Transparency, and Worker Autonomy

WorkPulse extends voluntary time tracking beyond passive logging into constructive workload protection. Research by Ferrara et al. (2022), Blank et al. (2023), and Parker and Grote (2022) emphasises that sociotechnical systems should support worker agency and healthy work design. By visualising Wes Carter's `52h` booking in red against a `40h` capacity line—and empowering delivery leads to simulate rebalancing in an isolated Draft Scenario (`-76h` overallocation) before publishing—the system redirects management attention toward *realistic staffing* rather than pressuring workers to work longer hours.

At the same time, Lunde et al. (2022) caution against assuming wellbeing gains purely from software design. Even a voluntary timer can feel coercive if an organisation informally penalises workers with fewer logged hours. Technical safeguards (manual correction rights, explicit break/PTO tracking, and zero hidden scoring) must therefore be paired with fair organisational governance.

## 5.3 Privacy, Governance, and Organisational Trust

Mettler (2024) warns of "surveillance creep" in connected workplaces where monitoring platforms gradually expand beyond stated operational needs. WorkPulse resists scope creep structurally: no client-side screenshot, keystroke, or webcam telemetry exists in the codebase, and `Privacy & Ethical Operations` discloses data visibility rules directly inside the application. Furthermore, moving role assignment out of open signup into admin-issued invitations and logging every sensitive governance action in an immutable Audit Log connects the privacy notice to enforceable system behaviour. Nonetheless, real organisational trust depends on human practices—workers' lived ability to review, correct, and discuss their records safely (Andrade et al., 2025; Kala and Lyons, 2025).

## 5.4 Visual-First Usability, Guidance, and Inclusive Access

Replacing dense text paragraphs with scannable visual primitives—the 6-stage WorkPulse Flow diagram, radial KPI gauges, Recharts bar/donut charts, and the contextual `? Guide` modal—directly lowers onboarding friction for non-technical users. Simultaneously, accessibility research by Srinivasan et al. (2023), Thompson et al. (2023), and Duarte et al. (2024) highlights that visual richness must remain accessible to assistive technologies. While WorkPulse incorporates semantic headings, ARIA attributes, keyboard-accessible capacity editing, and colour-independent icons/hatch patterns, full conformance requires dedicated screen-reader walkthroughs (NVDA, VoiceOver, JAWS) with textual data-table alternatives for every chart.

## 5.5 Technical Assurance, Hybrid Persistence, and Security

Following zero-trust principles (Chandramouli and Butcher, 2023), NIST SSDF (Souppaya, Scarfone and Dodson, 2022), and OWASP ASVS (OWASP Foundation, 2025), WorkPulse validates tenant boundaries and permissions inside pure domain services (`permissions.ts`) and encodes matching PostgreSQL Row Level Security policies and triggers in `supabase/migrations/002_workpulse_commercial_platform.sql`.

A deliberate architectural tradeoff deserves transparent discussion: to allow immediate, reproducible offline evaluation and one-click local distribution (`Start-WorkPulse.bat`) without requiring external cloud API keys, the default runtime uses the **Local Persistent Engine** (`localStorage` + `BroadcastChannel` live cross-tab sync), while `src/lib/supabase.ts` cleanly switches to Supabase Cloud whenever `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are provided in `.env`. While all automated negative security tests (`TenantIsolationError`, `PermissionDeniedError`, Client Guest redaction, approved-timesheet lock) passed in the domain layer, executing the SQL migrations and RLS policies against a live hosted Supabase PostgreSQL project remains a distinct deployment verification step once cloud credentials are supplied.

## 5.6 Updated Evidence Ladder, Contribution, and Limitations

Comparing the earlier Evidence Ladder against current verified proof clarifies exactly where the project stands:

| Evidence Tier | Previous 49-Page Report | Current Project Status |
|---|---|---|
| **Tier 1: Visual Interface & Information Architecture** | Verified (4 empty desktop screens) | **Fully Verified** (18 populated screens, custom branding, visual diagrams, `? Guide`) |
| **Tier 2: End-to-End Functional Behaviour & Math** | Unverified | **Fully Verified Locally** (`npm run build` 0 errors, `8/8` automated tests, live browser journeys) |
| **Tier 3: Multi-Tenant RBAC, Negative Security & Concurrency** | Unverified | **Verified in Domain Engine & Automated Tests** (PostgreSQL RLS SQL authored; live hosted cloud run pending credentials) |
| **Tier 4: Cross-Viewport Responsiveness & Performance** | Unverified | **Verified on Desktop (`1280x800`) & Mobile (`390x844`)** + 50-project/1,200-entry load test (`4.4ms`); formal AT screen-reader & tablet device tests pending |
| **Tier 5: Empirical Human Usability & Workplace Impact** | Out of scope / Future work | **Out of Scope / Future Work** (requires ethics-approved voluntary human-participant pilot) |

---

# Chapter 6: Conclusion and Recommendations

## 6.1 Conclusion

This project set out to design, build, and verify **WorkPulse**, a transparent remote work productivity monitoring and work operations web application that balances operational clarity with strict respect for employee privacy and autonomy. Across iterative DSR cycles, WorkPulse evolved from an empty four-screen mockup into a cohesive, visual-first, multi-tenant platform connecting request intake, project delivery, capacity and draft scenario planning, reload-persistent voluntary time tracking, weekly timesheet approvals, commercial finance visibility, truthful cohort reporting, published-only client access, and governance auditing.

Every core software workflow, permission boundary, failure mode, and responsive layout has been verified reproducibly through TypeScript compilation, Vite production bundling, an 8-suite automated test harness, and 16 live desktop and mobile browser captures. At the same time, the report maintains strict academic honesty: technical verification demonstrates a reliable, ethical software artefact, while live cloud Supabase execution, assistive-technology audits, and empirical workplace adoption trials remain clearly defined next steps.

## 6.2 Achievement of Project Objectives

- **Objective 1 (Secure Auth & RBAC):** Achieved and verified locally across 7 roles, 2 isolated organisations, authorised token invitations, and OWASP BOLA/RBAC negative tests; matching PostgreSQL RLS policies are authored and ready for cloud deployment.
- **Objective 2 (Intuitive Visual Dashboard & Truthful Reporting):** Fully achieved and verified with interactive flow diagrams, radial gauges, workload and margin charts, contextual `? Guide` modals, corrected task cohort metrics, drill-downs, and CSV exports.
- **Objective 3 (Time Tracking & Task Delivery):** Fully achieved and verified with reload-persistent self-initiated timers, duplicate-timer protection, manual missed-time logging, audited corrections, timesheet approval locks, task/milestone/blocker CRUD, and draft staffing scenarios.
- **Objective 4 (Cloud Backend & Near-Real-Time Updates):** Partially achieved in cloud execution, fully achieved in architecture and local live sync—full Supabase PostgreSQL schema, RLS policies, triggers, and Realtime hooks are implemented and environment-configured, with local `BroadcastChannel` near-real-time synchronization verified end-to-end.
- **Objective 5 (Responsive & Accessible Design):** Achieved and verified across desktop (`1280x800`) and mobile (`390x844`, `0px` overflow) viewports with keyboard controls and colour-independent indicators; formal screen-reader testing remains recommended.

## 6.3 Recommendations for Technical Deployment and Cloud Assurance

1. **Hosted Supabase Integration Suite:** Provision a staging Supabase project, apply `001_schema.sql`, `002_workpulse_commercial_platform.sql`, and `seed_commercial.sql`, configure `.env`, and run cross-JWT negative RLS integration tests directly against PostgREST and Supabase Realtime.
2. **External Operational Connectors:** Wire transactional email (SMTP/Resend) for invitation and approval notifications and OAuth accounting exports (Xero/QuickBooks) where live credentials exist, keeping unconfigured connectors clearly marked in `Admin -> Integrations & Diagnostics`.
3. **Bundle Optimisation & CI Pipeline:** Add manual Rollup chunk splitting for Recharts to eliminate Vite's >500 kB chunk advisory and run `npm run build` plus `npm test` automatically in GitHub Actions on every pull request.

## 6.4 Recommendations for Usability and Ethical Organisational Adoption

1. **Assistive-Technology & Tablet Audit:** Conduct structured screen-reader testing (NVDA, VoiceOver, JAWS) alongside physical tablet evaluations, adding collapsible accessible data tables beneath every Recharts visualisation.
2. **Formative Human-Participant Evaluation:** Conduct a voluntary, consent-based think-aloud usability study (Bürkle et al., 2024; Hertzum, 2024; Geszten, Hámornik and Hercegfi, 2024) using fictional datasets to validate whether workers and managers accurately distinguish effort metrics from delivery outcomes.
3. **Ethical Workplace Governance Policy:** Any organisation deploying WorkPulse should publish an explicit acceptable-use policy guaranteeing staff the right to inspect and amend time entries, challenge metric interpretations, and know exact retention periods. No employee should be sanctioned or ranked solely on logged hours or task counts; managers must interpret operational dashboards alongside task complexity, collaboration, quality, and contextual constraints.

## 6.5 Future Research and Final Remarks

Future empirical research should evaluate the deployed cloud system in a controlled organisational pilot measuring reporting accuracy, perceived workload fairness, psychological safety, and coordination efficiency against a pre-deployment baseline. WorkPulse demonstrates that modern software engineering can deliver rich operational visibility—spanning intake, capacity, delivery, time, and finance—without resorting to covert surveillance or reducing human work to an invasive activity score.

---

# References

- Anakpo, G., Nqwayibana, Z. and Mishi, S. (2023) ‘The impact of work-from-home on employee performance and productivity: A systematic review’, *Sustainability*, 15(5), article 4529. Available at: https://www.mdpi.com/2071-1050/15/5/4529 (Accessed: 5 December 2026).
- Andrade, M.D., Martínez-Córcoles, M., Fialho, P. and Guimaraes, M. (2025) ‘The effects of being under watch: The impact of electronic monitoring on remote workers’ psychological safety’, *Journal of Management & Organization*. Available at: https://doi.org/10.1017/jmo.2025.10039 (Accessed: 16 November 2026).
- Arcia, A., Stonbraker, S., Mangal, S. and Lor, M. (2024) ‘A practical guide to participatory design sessions for the development of information visualizations: Tutorial’, *Journal of Participatory Medicine*, 16, e64508. Available at: https://doi.org/10.2196/64508 (Accessed: 16 November 2026).
- Bach, B., Freeman, E., Abdul-Rahman, A., Turkay, C., Khan, S., Fan, Y. and Chen, M. (2023) ‘Dashboard design patterns’, *IEEE Transactions on Visualization and Computer Graphics*, 29(1), pp. 342–352. Available at: https://doi.org/10.1109/TVCG.2022.3209448 (Accessed: 25 November 2026).
- Bakker, A.B., Demerouti, E. and Sanz-Vergel, A. (2023) ‘Job Demands–Resources theory: Ten years later’, *Annual Review of Organizational Psychology and Organizational Behavior*, 10, pp. 25–53. Available at: https://doi.org/10.1146/annurev-orgpsych-120920-053933 (Accessed: 25 November 2026).
- Barrero, J.M., Bloom, N. and Davis, S.J. (2023) ‘The evolution of work from home’, *Journal of Economic Perspectives*, 37(4), pp. 23–50. Available at: https://doi.org/10.1257/jep.37.4.23 (Accessed: 25 November 2026).
- Baskerville, R., Pries-Heje, J. and Venable, J.R. (2026) ‘MEDS: Methodology for evaluation in design science’, *European Journal of Information Systems*, 35(5), pp. 830–847. Available at: https://doi.org/10.1080/0960085X.2026.2627280 (Accessed: 16 November 2026).
- Bhave, A. (2025) ‘StockValuation Pro: A Professional-Grade Web Application for Discounted Cash Flow Analysis and Portfolio Tracking’, *International Journal of Innovative Science and Research Technology*. Available at: https://www.academia.edu/download/124473128/IJISRT25AUG657.pdf (Accessed: 9 November 2026).
- Blank, L., Hock, E., Cantrell, A., Baxter, S. and Goyder, E. (2023) ‘Exploring the relationship between working from home, mental and physical health and wellbeing: A systematic review’, *Public Health Research*, 11(4), pp. 1–100. Available at: https://pubmed.ncbi.nlm.nih.gov/37452651/ (Accessed: 5 December 2026).
- Bloom, N., Han, R. and Liang, J. (2024) ‘Hybrid working from home improves retention without damaging performance’, *Nature*, 630, pp. 920–925. Available at: https://doi.org/10.1038/s41586-024-07500-2 (Accessed: 9 November 2026).
- Brinson, N., Amini, B., Lemon, L. and Bawole, C. (2024) ‘Electronic performance monitoring: The role of reactance, trust, and privacy concerns in predicting job satisfaction in the post-pandemic workplace’, *Cyberpsychology: Journal of Psychosocial Research on Cyberspace*, 18(5), article 10. Available at: https://doi.org/10.5817/CP2024-5-10 (Accessed: 9 November 2026).
- Bürkle, T., Miletic, M., Löffel, K., Giunta, S., Bayraktar, Y., Salzmann, P. and Holm, J. (2024) ‘Usability evaluation in a remote access scenario’, *Studies in Health Technology and Informatics*, 315, pp. 415–420. Available at: https://doi.org/10.3233/SHTI240180 (Accessed: 16 November 2026).
- Cabaço, F. (2024) ‘Supabase Realtime: Broadcast and Presence Authorization’, *Supabase Blog*, 13 August. Available at: https://supabase.com/blog/supabase-realtime-broadcast-and-presence-authorization (Accessed: 9 November 2026).
- Cabrita, J. and Eiffe, F.F. (2023) *Hybrid work in Europe: Concept and practice*. Eurofound research report. Available at: https://www.eurofound.europa.eu/en/publications/all/hybrid-work-europe-concept-and-practice (Accessed: 9 November 2026).
- Chandramouli, R. and Butcher, Z. (2023) *A zero trust architecture model for access control in cloud-native applications in multi-cloud environments*. NIST SP 800-207A. Gaithersburg, MD: National Institute of Standards and Technology. Available at: https://csrc.nist.gov/pubs/sp/800/207/A/final (Accessed: 5 December 2026).
- Cybersecurity and Infrastructure Security Agency (2023) *Shifting the balance of cybersecurity risk: Principles and approaches for secure by design software*. Available at: https://www.cisa.gov/resources-tools/resources/secure-by-design (Accessed: 16 November 2026).
- Duarte, D., Costa, R., Bizarro, P. and Duarte, C. (2024) ‘AutoVizuA11y: A tool to automate screen reader accessibility in charts’, *Computer Graphics Forum*, 43(3), e15099. Available at: https://onlinelibrary.wiley.com/doi/10.1111/cgf.15099 (Accessed: 5 December 2026).
- European Union Agency for Cybersecurity (2025) *ENISA Threat Landscape 2025*. Available at: https://www.enisa.europa.eu/publications/enisa-threat-landscape-2025 (Accessed: 16 November 2026).
- Ferrara, B., Pansini, M., De Vincenzi, C., Buonomo, I. and Benevene, P. (2022) ‘Investigating the role of remote working on employees’ performance and well-being: An evidence-based systematic review’, *International Journal of Environmental Research and Public Health*, 19(19), article 12373. Available at: https://pubmed.ncbi.nlm.nih.gov/36231675/ (Accessed: 5 December 2026).
- Gagné, M., Parker, S.K., Griffin, M.A., Dunlop, P.D., Knight, C., Klonek, F.E. and Parent-Rocheleau, X. (2022) ‘Understanding and shaping the future of work with self-determination theory’, *Nature Reviews Psychology*, 1(7), pp. 378–392. Available at: https://doi.org/10.1038/s44159-022-00056-w (Accessed: 25 November 2026).
- Geszten, D., Hámornik, B.P. and Hercegfi, K. (2024) ‘Team usability testing: Development and validation of a groupware usability evaluation method’, *Cognition, Technology & Work*, 26, pp. 487–506. Available at: https://doi.org/10.1007/s10111-024-00759-5 (Accessed: 16 November 2026).
- Gibbs, M., Mengel, F. and Siemroth, C. (2023) ‘Work from home and productivity: Evidence from personnel and analytics data on information technology professionals’, *Journal of Political Economy Microeconomics*, 1(1), pp. 7–41. Available at: https://doi.org/10.1086/721803 (Accessed: 25 November 2026).
- Glavin, P., Bierman, A. and Schieman, S. (2024) ‘Private Eyes, They See Your Every Move: Workplace Surveillance and Worker Well-Being’, *Social Currents*, 11(4), pp. 327–345. Available at: https://doi.org/10.1177/23294965241228874 (Accessed: 9 November 2026).
- Gregor, S. and Zwikael, O. (2024) ‘Design science research and the co-creation of project management knowledge’, *International Journal of Project Management*, 42(3), article 102584. Available at: https://doi.org/10.1016/j.ijproman.2024.102584 (Accessed: 16 November 2026).
- Grisold, T., Seidel, S., Heck, M. and Berente, N. (2024) ‘Digital Surveillance in Organizations’, *Business & Information Systems Engineering*, 66, pp. 401–410. Available at: https://doi.org/10.1007/s12599-024-00866-7 (Accessed: 9 November 2026).
- Hackney, A., Yung, M., Somasundram, K.G., Nowrouzi-Kia, B., Oakman, J. and Yazdani, A. (2022) ‘Working in the digital economy: A systematic review of the impact of work from home arrangements on personal and organizational performance and productivity’, *PLOS ONE*, 17(10), e0274728. Available at: https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0274728 (Accessed: 5 December 2026).
- Hall, C.E., Davidson, L., Brooks, S.K., Greenberg, N. and Weston, D. (2023) ‘The relationship between homeworking during COVID-19 and both, mental health, and productivity: A systematic review’, *BMC Psychology*, 11(1), article 188. Available at: https://pubmed.ncbi.nlm.nih.gov/37370153/ (Accessed: 5 December 2026).
- Harmer, B. and Copplestone, P. (2026) ‘Supabase Security Retro: 2025’, *Supabase Blog*, 7 January. Available at: https://supabase.com/blog/supabase-security-2025-retro (Accessed: 9 November 2026).
- Harvey, N. and DeBellis, D. (2024) ‘Highlights from the 10th DORA report’, *Google Cloud Blog*, 22 October. Available at: https://cloud.google.com/blog/products/devops-sre/announcing-the-2024-dora-report (Accessed: 16 November 2026).
- Hertzum, M. (2024) ‘Concurrent or retrospective thinking aloud in usability tests: A meta-analytic review’, *ACM Transactions on Computer-Human Interaction*, 31(3), article 37. Available at: https://doi.org/10.1145/3665327 (Accessed: 16 November 2026).
- Information Commissioner's Office (2026a) *Data protection and monitoring workers*. Employment practices guidance. Available at: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/employment/monitoring-workers/data-protection-and-monitoring-workers/ (Accessed: 9 November 2026).
- Information Commissioner's Office (2026b) *Checklists: Monitoring workers*. Available at: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/employment/monitoring-workers/checklists/ (Accessed: 9 November 2026).
- International Labour Organization and World Health Organization (2022) *Healthy and safe telework: Technical brief*. Geneva: WHO & ILO.
- International Organization for Standardization (2022) *ISO/IEC 27001:2022: Information security, cybersecurity and privacy protection—Information security management systems—Requirements*. Available at: https://www.iso.org/standard/27001 (Accessed: 9 November 2026).
- International Organization for Standardization (2023) *ISO/IEC 25010:2023: Systems and software engineering—SQuaRE—Product quality model*. Available at: https://www.iso.org/standard/78176.html (Accessed: 16 November 2026).
- International Organization for Standardization (2025a) *ISO 9241-171:2025: Ergonomics of human-system interaction—Software accessibility*. Available at: https://www.iso.org/standard/86308.html (Accessed: 16 November 2026).
- International Organization for Standardization (2025b) *ISO/IEC 27701:2025: Privacy information management systems—Requirements and guidance*. Available at: https://www.iso.org/standard/27701 (Accessed: 16 November 2026).
- International Software Testing Qualifications Board (2023) ‘ISTQB releases Certified Tester Foundation Level v4.0 (CTFL)’, 9 May. Available at: https://www.istqb.org/istqb-releases-certified-tester-foundation-level-v4-0-ctfl/ (Accessed: 9 November 2026).
- Kala, N. and Lyons, E. (2025) *The effects of digital surveillance and managerial clarity on performance*. NBER Working Paper 33348. Available at: https://www.nber.org/papers/w33348 (Accessed: 16 November 2026).
- Lepe-Salazar, F., Escobedo, L. and Nakajima, T. (2025) ‘Novice-friendly probes for the gathering and analysis of requirements and subsequent design of software’, *International Journal of Human-Computer Studies*, 195, article 103405. Available at: https://doi.org/10.1016/j.ijhcs.2024.103405 (Accessed: 16 November 2026).
- Lunde, L.-K., Fløvik, L., Christensen, J.O., Johannessen, H.A., Finne, L.B., Jørgensen, I.L., Mohr, B. and Vleeshouwers, J. (2022) ‘The relationship between telework from home and employee health: A systematic review’, *BMC Public Health*, 22, article 47. Available at: https://link.springer.com/article/10.1186/s12889-021-12481-2 (Accessed: 5 December 2026).
- Mettler, T. (2024) ‘The connected workplace: Characteristics and social consequences of work surveillance in the age of datification, sensorization, and artificial intelligence’, *Journal of Information Technology*, 39(3). Available at: https://journals.sagepub.com/doi/full/10.1177/02683962231202535 (Accessed: 5 December 2026).
- Nasir, A.H.M., Mat Surin, E.S. and Ahmad, M.N. (2024) ‘Towards unified information dashboard design: Common principles, practices, and challenges’, *Procedia Computer Science*, 234, pp. 1586–1592. Available at: https://doi.org/10.1016/j.procs.2024.03.161 (Accessed: 16 November 2026).
- National Institute of Standards and Technology (2024) *The NIST Cybersecurity Framework (CSF) 2.0*. NIST CSWP 29. Available at: https://csrc.nist.gov/pubs/cswp/29/the-nist-cybersecurity-framework-csf-20/final (Accessed: 9 November 2026).
- National Institute of Standards and Technology (2025) *Digital Identity Guidelines: Authentication and Authenticator Management* (NIST SP 800-63B). Gaithersburg, MD: NIST.
- Orbis Cascade Alliance (2026) *Design a user testing study*. Available at: https://www.orbiscascade.org/programs/dux/documentation/user-testing-toolkit/guide/design-a-study/ (Accessed: 16 November 2026).
- OWASP Foundation (2023) *OWASP Top 10 API Security Risks – 2023*. Available at: https://api-security.owasp.org/editions/2023/en/0x11-t10/ (Accessed: 9 November 2026).
- OWASP Foundation (2025) *OWASP Application Security Verification Standard (ASVS), version 5.0.0*. Available at: https://asvs.owasp.org/ (Accessed: 5 December 2026).
- Parker, S.K. and Grote, G. (2022) ‘More than “more than ever”: Revisiting a work design and sociotechnical perspective on digital technologies’, *Applied Psychology*, 71(4), pp. 1215–1223. Available at: https://iaap-journals.onlinelibrary.wiley.com/doi/10.1111/apps.12425 (Accessed: 5 December 2026).
- PostgreSQL Global Development Group (2024) ‘PostgreSQL 17 Released!’, 26 September. Available at: https://www.postgresql.org/about/news/postgresql-17-released-2936/ (Accessed: 9 November 2026).
- Postman (2025) *2025 State of the API Report*. Available at: https://www.postman.com/state-of-api/2025/ (Accessed: 16 November 2026).
- Ravid, D.M., White, J.C., Tomczak, D.L., Miles, A.F. and Behrend, T.S. (2023) ‘A meta-analysis of the effects of electronic performance monitoring on work outcomes’, *Personnel Psychology*, 76(1), pp. 5–40. Available at: https://doi.org/10.1111/peps.12514 (Accessed: 9 November 2026).
- Setlur, V., Correll, M., Satyanarayan, A. and Tory, M. (2024) ‘Heuristics for supporting cooperative dashboard design’, *IEEE Transactions on Visualization and Computer Graphics*, 30(1), pp. 370–380. Available at: https://doi.org/10.1109/TVCG.2023.3327158 (Accessed: 16 November 2026).
- Siegel, R., König, C.J. and Lazar, V. (2022) ‘The impact of electronic monitoring on employees’ job satisfaction, stress, performance, and counterproductive work behavior: A meta-analysis’, *Computers in Human Behavior Reports*, 8, article 100227. Available at: https://doi.org/10.1016/j.chbr.2022.100227 (Accessed: 25 November 2026).
- Souppaya, M., Scarfone, K. and Dodson, D. (2022) *Secure software development framework (SSDF) version 1.1: Recommendations for mitigating the risk of software vulnerabilities*. NIST SP 800-218. Gaithersburg, MD: National Institute of Standards and Technology. Available at: https://csrc.nist.gov/pubs/sp/800/218/final (Accessed: 5 December 2026).
- Sridharan, P. (2025) ‘Supabase Auth: Build vs. Buy’, *Supabase Blog*, 12 August. Available at: https://supabase.com/blog/supabase-auth-build-vs-buy (Accessed: 9 November 2026).
- Srinivasan, A., Harshbarger, T., Hilliker, D. and Mankoff, J. (2023) ‘Azimuth: Designing accessible dashboards for screen reader users’, *Proceedings of the 25th International ACM SIGACCESS Conference on Computers and Accessibility (ASSETS ’23)*. New York: ACM. Available at: https://www.tableau.com/research/publications/azimuth-designing-accessible-dashboards-screen-reader-users (Accessed: 5 December 2026).
- The React Team (2024) ‘React v19’, *React Blog*, 5 December. Available at: https://react.dev/blog/2024/12/05/react-19 (Accessed: 9 November 2026).
- Theres, C. and Strohmeier, S. (2024) ‘Consolidating the theoretical foundations of digital human resource management acceptance and use research: A meta-analytic validation of UTAUT’, *Management Review Quarterly*, 74, pp. 2683–2715. Available at: https://doi.org/10.1007/s11301-023-00367-z (Accessed: 25 November 2026).
- Thompson, J., Martinez, J., Sarikaya, A., Cutrell, E. and Lee, B. (2023) ‘Chart Reader: Accessible visualization experiences designed with screen reader users’, *Proceedings of the 2023 CHI Conference on Human Factors in Computing Systems*. ACM. Available at: https://www.microsoft.com/en-us/research/publication/chart-reader-accessible-visualization-experiences-designed-with-screen-reader-users/ (Accessed: 5 December 2026).
- Tizard, J., Rietz, T. and Blincoe, K. (2024) ‘Elicitation revisited for more inclusive requirements engineering’, in *Equity, Diversity, and Inclusion in Software Engineering*. Apress, pp. 91–104. Available at: https://doi.org/10.1007/978-1-4842-9651-6_6 (Accessed: 16 November 2026).
- Vite (2025) ‘Vite 7.0 is out!’, *Vite Blog*, 24 June. Available at: https://vite.dev/blog/announcing-vite7 (Accessed: 9 November 2026).
- Vitest (2025) ‘Vitest 3.0 is out!’, *Vitest Blog*, 17 January. Available at: https://vitest.dev/blog/vitest-3 (Accessed: 16 November 2026).
- Vo, Q. (2022) *Implementing a Web Application to Manage Personal Online Courses and Projects*. Theseus. Available at: https://www.theseus.fi/handle/10024/789001 (Accessed: 9 November 2026).
- Wagner, J. (2024) ‘Interaction to Next Paint becomes a Core Web Vital on March 12’, *web.dev*. Available at: https://web.dev/blog/inp-cwv-march-12 (Accessed: 9 November 2026).
- Wathan, A. (2025) ‘Tailwind CSS v4.0’, *Tailwind CSS Blog*, 22 January. Available at: https://tailwindcss.com/blog/tailwindcss-v4 (Accessed: 9 November 2026).
- WebAIM (2025) *The WebAIM Million: The 2025 report on the accessibility of the top 1,000,000 home pages*, 31 March. Available at: https://webaim.org/projects/million/2025 (Accessed: 16 November 2026).
- Wieser, L. and Abraham, M. (2024) ‘Employee acceptance of digital monitoring systems while working from home’, *New Technology, Work and Employment*, 39(1), pp. 109–142. Available at: https://doi.org/10.1111/ntwe.12280 (Accessed: 16 November 2026).
- Zigisova, J. and Akrap, I. (2024) ‘Performance’, in *The 2024 Web Almanac*. HTTP Archive, 11 November. Available at: https://almanac.httparchive.org/en/2024/performance (Accessed: 16 November 2026).
