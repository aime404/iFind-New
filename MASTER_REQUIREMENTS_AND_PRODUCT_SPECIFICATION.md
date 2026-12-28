# iFind --- Master Requirements and Product Specification

**Product:** iFind --- Campus Lost & Found Management and Recovery
System\
**Institution:** University of Lay Adventists of Kigali (UNILAK)\
**Initial Campus:** UNILAK Kigali Campus\
**Project Owner:** Aime Maurice\
**Development Strategy:** New project and repository; responsive web
first\
**Approved Visual Direction:** Hybrid Premium and Futuristic\
**Document Status:** Authoritative baseline for project planning (Revised v1.5 — Milestone 1 Sign-Off Alignment, 2026-12-28)

------------------------------------------------------------------------

## 1. Product Vision

iFind is a centralized campus lost-and-found management and recovery
system designed to replace informal WhatsApp groups, notice boards and
undocumented manual handovers.

It will connect digital reporting, intelligent discovery, ownership
verification, physical custody, communication and accountable item
recovery in one platform.

The system must be a real, secure, functional product---not a prototype
containing mock data or non-functional interface elements.

## 2. Development Strategy

-   Start an entirely new project and repository.
-   Preserve the previous iFind implementation untouched.
-   Build a responsive web application first.
-   Plan Android and iOS applications as subsequent development phases.
-   Use a modular monolithic architecture initially.
-   Develop and validate one milestone at a time.
-   Target approximately five weeks for the web MVP, recognizing that
    quality takes priority over the deadline.

## 3. User Roles and Authority

### Student

-   Register and log in.
-   Report lost and found items.
-   Browse and search listings.
-   Receive potential matches.
-   Submit ownership claims and supporting evidence.
-   Communicate privately with other users.
-   Track reports, claims and handovers.
-   Manage profile and notification preferences.

### Staff

-   Access standard user features.
-   Perform additional duties only when explicitly granted the required
    permissions.
-   May be authorized as a custodian.

### Custodian

Custodian duties may be assigned to existing university staff or
dedicated custodian accounts.

Custodian authorization must be explicit, campus-scoped and revocable.

Responsibilities include:

-   Registering received items.
-   Recording condition, photographs and storage details.
-   Managing custody records.
-   Recording custody transfers.
-   Providing physical verification when requested.
-   Releasing items after appropriate authorization.
-   Recording handover confirmations.

Custodians do not independently decide ownership claims by default.

### Admin

Campus-level operational authority.

Responsibilities:

-   Review and approve institutional eligibility.
-   Manage users and reports within assigned campus.
-   Review ownership claims and evidence.
-   Request custodian assistance for physical verification.
-   Make and document ownership decisions.
-   Manage disputes, moderation and complaints.
-   Manage custody and handover operations.
-   Monitor unresolved cases and campus statistics.

Admins cannot create Super Admins or modify global institutional
settings unless separately authorized.

### Super Admin

Institution-wide authority.

Responsibilities:

-   All Admin capabilities.
-   Create and manage campuses.
-   Create, assign and manage campus administrators.
-   Manage users across campuses.
-   Configure global policies, categories, permissions and notification
    settings.
-   Access institution-wide analytics and exports.
-   Monitor campus operations and unresolved cases.

All permissions must be enforced on the backend. Campus-level data
isolation and audit trails are mandatory.

## 4. Account and Identity Management

Registration must support students and staff.

Users may register with personal email addresses. An institutional email
domain must not be mandatory.

Login identifiers:

-   Email address.
-   Registration number.
-   Phone number.

Registration must collect sufficient information for institutional
eligibility review.

Institutional eligibility verification uses administrator manual review
and approval. Reapplications are unlimited, each submission creates a
distinct historical application record, and each reapplication receives a
fresh review. Users do not receive intermediate verification progress
tracking; they receive notifications when decisions are made, while
administrators retain internal verification status tracking.

Email verification is a separate technical lifecycle (single-use,
time-limited token delivered via Resend) and does not automatically
approve institutional eligibility.

This process is separate from item ownership verification.

All registered users may submit lost and found reports without waiting for
institutional verification approval. (Access restrictions for unverified
users on claims, messaging, and collection are tracked as a proposed
default pending Product Owner confirmation.)

Required account capabilities:

-   Profile viewing and editing.
-   Profile photographs.
-   Optional phone number updates (no SMS verification).
-   Secure email changes with verification of the replacement email
    before changing the active primary email.
-   Secure password changes and resets.
-   Session management and logout.
-   Notification preferences.
-   Privacy settings.
-   Account deactivation requests (requires current-password
    confirmation; no separate email confirmation required; blocked while
    unresolved obligations remain; 7-calendar-day grace period with
    immediate cancellation/restoration without Admin approval and no
    additional grace-period reminders; obligation recheck before
    finalization; permanent deletion of the entire user account and
    personal data after the grace period except records legally or
    institutionally required to be retained under minimization,
    anonymization/pseudonymization, and deterministic machine-readable
    scoped legal-hold controls (with fail-safe preservation); deletion
    cancellation and finalization serialize on the account record;
    legal-hold release re-evaluates other active holds and retention
    rules before resuming any eligible deletion; no built-in
    personal-data export facility required; fresh registration and fresh
    institutional verification permitted afterwards without restoring
    old privileges).
-   Graduated misconduct enforcement (warnings, temporary restrictions,
    suspension freezing active claims/messaging/reporting/recovery, and
    termination) with user appeals reviewed by the original Admin while
    restrictions remain active.
-   Re-verification after sensitive identity changes.

Registration numbers and account roles must not be freely editable by
users.

## 5. Lost and Found Management

Users must be able to submit lost and found reports containing:

-   Item title and description.
-   Category.
-   Photographs.
-   Date and approximate location.
-   Relevant distinguishing characteristics.
-   Contact and recovery information where appropriate.

Users must be able to:

-   Edit permitted report information.
-   Browse and search reports.
-   Filter and sort results.
-   View item details.
-   Track report status.
-   Receive relevant notifications.

Administrators must be able to approve, reject, edit, archive and
moderate reports according to their permissions.

Public listings must expose only limited general information (general
item description, category, approximate location, and relevant date
information) and must not expose sensitive personal information,
distinguishing characteristics, hidden item features, serial numbers, or
private ownership evidence. Uploaded photographs are subject to
automated privacy/content checks and authorized moderation workflows.

## 6. Smart Matching

The system will identify potential relationships between lost and found
reports.

Initial technical approach:

-   TF-IDF text representation.
-   Cosine similarity.
-   Contextual scoring using category, location and date.
-   Python and scikit-learn.

The matching engine must:

-   Identify potential matches.
-   Explain relevant matching signals where practical.
-   Notify relevant users.
-   Allow users and administrators to review suggestions.
-   Support configurable thresholds and algorithm versioning.
-   Be evaluated using suitable precision and recall measurements.

**Critical rule:** A match is only a suggestion. It never proves
ownership and must never automatically approve a claim or release an
item.

Any proposed threshold must be validated rather than treated as
scientifically established without testing.

## 7. Claims and Ownership Verification

Users must be able to submit claims with supporting evidence.

Evidence may include descriptions, distinguishing characteristics,
photographs and other relevant information.

Claim evidence must be private and accessible only to authorized
parties.

### Approved verification procedure

1.  User submits an ownership claim.
2.  System records the claim and evidence.
3.  Authorized administrator reviews the evidence.
4.  Administrator requests physical verification from a custodian when
    necessary.
5.  Custodian records physical observations and findings.
6.  Administrator considers all available evidence.
7.  Administrator makes the final decision and records reasons.
8.  Approved claims proceed to an authorized handover.

Administrators retain final decision-making responsibility unless a
separate university-approved delegation policy is introduced.

The system must support:

-   Multiple competing claims (only one may be approved at a time;
    inconclusive claims leave the item securely held).
-   Disputed ownership.
-   Evidence comparison (descriptions, hidden features, photographs,
    receipts, serial numbers, purchase records, identifying marks).
-   Escalation.
-   Documented approval and rejection.
-   Appeals or reconsideration (all directly affected parties may appeal
    ownership decisions with no fixed submission deadline, independently
    reviewed by a different authorized senior reviewer or institutional
    appeals panel).
-   Complete decision history.

Institutional eligibility and item ownership verification must remain
separate workflows.

## 8. Physical Custody and Official Exchange Point

Each campus will have one central official exchange point.

It will provide an identifiable location for receiving, registering,
storing, securing and releasing found property.

The system must record:

-   Unique item reference.
-   Depositor.
-   Date and time received.
-   Item condition and photographs.
-   Current custodian.
-   Storage location.
-   Every custody transfer.
-   Release authorization.
-   Recipient confirmation.
-   Digital handover receipt.

Unique item reference numbers are used for custody identification. QR codes
are optional; an authorized Admin determines whether a particular item
should have a QR code. Any generated QR code must contain only an
opaque, non-sensitive reference and must never expose personal
information or private ownership evidence.

### Two approved recovery pathways

**Pathway A: Direct finder-to-owner handover**

Suitable lightweight and low-risk items may be handed directly from
finder to verified owner. No Custodian participation is required.

Example items include student cards, notebooks, pens and small personal
belongings.

The authenticated finder must independently confirm giving the item, and
the authenticated approved owner must independently confirm receiving
it; the digital handover receipt is generated only after both
independent confirmations are recorded.

**Pathway B: Custodian-managed handover**

1.  Item is reported.
2.  Item is deposited at the official exchange point (or secure
    after-hours controlled-access deposit facility).
3.  Custodian records physical custody (distinguishing physical receiver
    with verifiable acknowledgement—including secure single-use PIN
    delivered only to the named receiver via in-app/email—or documented
    eligible-staff witness exception, intake registrar, and responsible
    custodian).
4.  User submits ownership claim.
5.  Administrator verifies ownership.
6.  Collection is authorized.
7.  Authorized Custodian independently confirms physical release, and
    verified owner independently confirms physical collection (during
    normal UNILAK working hours; after-hours collections are deferred
    until the next normal working day).
8.  Handover receipt is generated only after both independent
    confirmations are valid.

University staff who are not permanently assigned Custodians may receive
explicit, campus/exchange-point-scoped, time-limited, revocable, and
auditable temporary custody-transfer authorization, which never grants
Admin or Super Admin privileges.

Exchange-point closure or replacement must follow a controlled
transition identifying outstanding items, custody responsibilities, and
the approved replacement exchange point while preserving historical
records.

Not every handover requires a custodian. However, accountability and
digital records are mandatory for both pathways.

Handling procedures should be configurable according to risk:

-   Low-risk: direct handover may be permitted.
-   Medium-risk: administrator determines appropriate handling.
-   High-value or sensitive: official custody normally required.
-   Restricted or disputed: controlled administrative handling.

Risk classification must not be treated as proof of ownership.

## 9. Unclaimed Property

The university must establish and approve retention periods.

The system must:

-   Record the date an item enters custody.
-   Track its retention period.
-   Generate reminders.
-   Identify items whose retention period has expired.
-   Make expired items eligible for administrative review.

Items must never be automatically disposed of merely because the
retention period expires.

An authorized university representative must approve disposal or
donation.

The system must record the authorization, decision, date, responsible
personnel and disposition details.

Retention periods must be configurable by authorized administrators and
may vary by category in accordance with university policy.

## 10. Private Messaging

The platform must provide authenticated one-to-one private
conversations.

Requirements:

-   Real-time communication using WebSockets.
-   PostgreSQL message persistence.
-   Message timestamps.
-   Read indicators.
-   Unread counts.
-   Conversation history.
-   Item-linked conversations.
-   Relevant image attachments.
-   Message reporting.
-   Appropriate moderation and privacy controls.

Sensitive ownership evidence must use the separate claim workflow rather
than ordinary chat attachments.

Conversations must only be accessible to their participants and
specifically authorized personnel under controlled administrative
procedures. Configurable institutional retention and legal holds apply
for disputes and investigations, preserving relevant messages,
attachments, and evidence when a legal hold is active.

## 11. Notifications

The web MVP must support both required channels:

-   Email (via Resend).
-   In-app notifications.

**No SMS OTPs, SMS notifications, or SMS provider integration** are part of
the system.

Users must be able to configure their channel preferences and event
preferences.

Required capabilities:

-   Notification history.
-   Delivery status tracking (distinguishing provider acceptance from
    confirmed delivery) and durable retry handling with idempotency.
-   Language-aware notification templates.
-   Secure notification content.
-   Mandatory security and institutionally required communications that
    cannot be disabled through ordinary preferences.

Planned email provider: Resend.

The architecture must allow notification providers to be changed without
redesigning the entire system.

## 12. Languages and Internationalization

Supported languages:

-   English.
-   Kinyarwanda.
-   French.

Users must be able to select their preferred language.

Localization must cover:

-   Navigation.
-   Forms.
-   Buttons.
-   Validation errors.
-   System messages.
-   Notifications.
-   Email and in-app notification templates.
-   Help content.

Use a proper internationalization framework. Do not maintain separate
manually duplicated application screens.

Test translations, layout overflow, dates and number formatting.

## 13. Administration and Analytics

Admin dashboards must provide operational oversight of:

-   Lost reports.
-   Found reports.
-   Matched reports.
-   Pending claims.
-   Approved and rejected claims.
-   Handed-over items.
-   Unclaimed items.
-   Unresolved and disputed cases.
-   Custody activity.
-   User activity.

Super Admin dashboards must additionally provide institution-wide and
campus-comparison analytics.

Authorized exports must include appropriate CSV and PDF capabilities.

Potential performance measures:

-   Successful recovery rate.
-   Average recovery time.
-   Unclaimed property.
-   Outstanding cases.
-   Matching precision.
-   Matching recall.
-   User satisfaction.

Analytics must use actual database information, not fabricated
statistics.

## 14. Security, Privacy and Accountability

Mandatory requirements:

-   Backend-enforced role-based access control.
-   Campus-scoped permissions and data isolation.
-   Secure password hashing.
-   Secure access and refresh token handling.
-   Restricted claim evidence access.
-   Secure image upload validation.
-   Audit logging.
-   Input validation and rate limiting.
-   Protection against unauthorized access and common web
    vulnerabilities.
-   Secure session management.
-   Backup and restoration procedures.
-   Monitoring and error logging.
-   Appropriate privacy and data retention policies.

All important administrative, identity, claim, custody and handover
actions must be auditable.

Design for applicable Rwanda data-protection requirements and UNILAK
institutional policies. Do not assume legal compliance without review.

## 15. Approved Visual Direction

**Hybrid Premium and Futuristic**

The visual foundation must be premium, professional, modern and
attractive.

Design characteristics:

-   Deep navy navigation.
-   Premium blue-and-white foundation.
-   Electric-blue accents.
-   Clean white and soft-blue content surfaces.
-   Tasteful gradients and subtle glass effects.
-   Refined typography.
-   Consistent spacing and visual hierarchy.
-   High-quality icons and imagery.
-   Subtle shadows.
-   Smooth, meaningful micro-interactions.

Avoid:

-   Generic dashboard templates.
-   Excessive neon or glowing effects.
-   Overloaded gradients.
-   Cluttered layouts.
-   Excessive rounded cards.
-   Amateur-looking forms.
-   Fake statistics or decorative features without function.

The design must support responsive desktop, tablet and mobile layouts,
accessibility and distinct user, administrator and custodian
experiences.

Actual high-fidelity screen references must be created and approved
before major frontend implementation.

## 16. Technical Architecture

Existing preferred technology direction:

**Frontend**

-   React.
-   Vite.
-   TypeScript.
-   Tailwind CSS.

**Mobile future phase**

-   React Native.
-   Expo.

**Backend**

-   Python 3.14.
-   FastAPI.
-   REST APIs.
-   WebSockets (authenticated via short-lived single-use connection tickets).

**Database**

-   PostgreSQL.
-   Neon PostgreSQL.
-   SQLAlchemy 2.0.
-   Alembic migrations.

**Authentication**

-   JWT access and refresh tokens.
-   Secure password hashing with bcrypt.

**Additional services**

-   scikit-learn for smart matching.
-   Cloudinary for image storage.
-   Resend for email.
-   Git and GitHub.

**Deployment direction**

-   Vercel for web frontend.
-   Render for backend.

Use a modular monolith initially, with clear boundaries between
authentication, users, reports, matching, claims, custody, messaging,
notifications and administration.

The new project must not modify or reuse the old project's database
without explicit approval. Use a separate development database or Neon
branch and confirm the environment before any database changes.

### Mandatory Neon PostgreSQL configuration

PostgreSQL hosted on Neon is the approved database choice. Do not
substitute another database without explicit Product Owner approval.

-   Use a separate Neon project or properly isolated database
    environment for the new iFind application.
-   Separate development, testing/staging and production environments.
-   Use Neon's pooled connection string for normal application traffic
    where appropriate.
-   Use a direct, non-pooled connection for Alembic migrations and
    operations requiring a persistent session.
-   Store credentials in environment variables; never commit them to
    Git.
-   Use SQLAlchemy 2.0 and Alembic for schema management.
-   Define foreign keys, indexes, unique constraints, transaction
    boundaries and data-integrity rules.
-   Document backup, restoration and recovery procedures.
-   Evaluate Neon region selection in relation to the backend hosting
    region.
-   Document connection pooling, idle-compute behavior, retries and
    production availability considerations.
-   PostgreSQL stores persistent messages; FastAPI WebSockets handle
    real-time communication.
-   Do not create, modify or migrate any database during the initial
    planning-only task.

## 17. Development Roadmap

1.  Project Foundation and Architecture.
2.  UI/UX and Frontend Foundation.
3.  Database and Backend Foundation.
4.  Authentication and User Management.
5.  Lost and Found Reporting.
6.  Search, Discovery and Smart Matching.
7.  Claims and Ownership Verification.
8.  Custody and Handover Management.
9.  Messaging and Notifications.
10. Admin and Super Admin Platforms.
11. Testing, Security and Quality Assurance.
12. Deployment and Final Validation.

Each milestone must have:

-   Defined scope.
-   Implementation tasks.
-   Acceptance criteria.
-   Relevant tests.
-   Evidence of completion.
-   Explicit approval before moving to the next major stage.

The proposed five-week timeline is a target, not permission to
compromise quality. Android and iOS applications are future phases, not
part of the initial web MVP.

## 18. Outstanding Decisions

These remain to be researched or confirmed. They must not be treated as
approved decisions:

-   University-approved retention periods.
-   Exchange point operating hours and staffing.
-   Detailed category-specific handling rules.
-   Authorized custodians and backup personnel.
-   Message and institutional record retention periods.
-   Final legal and institutional privacy requirements.
-   Hosting-region, backup frequency, retention, RTO, and RPO
    configuration.
-   Final matching threshold based on evaluation.
-   Unverified registered user access restrictions (proposed default).

## 19. Product Acceptance Principle

A feature is not complete merely because a page exists or a button is
visible.

Every feature must have working backend behavior, appropriate
authorization, persistence where required, error handling, validation
and tests.

No mock data may be presented as live production data.

No critical security or accountability requirement may be skipped to
meet the proposed timeline.

This document is the authoritative product baseline. Any change to an
approved requirement must be documented and approved by the Product
Owner.
