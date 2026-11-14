# Product and Engineering Context

For the implemented staff reconciliation queue, contract and verification limits, read [IC-3 queue implementation](IC3_QUEUE_IMPLEMENTATION.md).

For the next staff queue's primary-source research, bounded API/UI plan and acceptance tests, read [IC-3 reconciliation queue research](IC3_RECONCILIATION_QUEUE_RESEARCH_AND_PLAN.md) (planning only).

For explicit resolution grants, evidence-linked atomic case closure and verification limits, read [IC-2 safe case resolution](IC2_SAFE_CASE_RESOLUTION.md).

For staff case assignment, append-only notes, retry/concurrency controls and the review-state correction, read [IC-2 case ownership and notes](IC2_CASE_OWNERSHIP_AND_NOTES.md).

For the payment verification review, redacted append-only evidence and state-event links, read [Payment verification evidence](PAYMENT_VERIFICATION_EVIDENCE_REVIEW.md).

For the implemented staff payment investigation page, research, permissions, configuration and verification limits, read [IC-1 payment investigation](IC1_PAYMENT_INVESTIGATION_RESEARCH_AND_BUILD.md).

**Current decision record (19 October 2026):** [Product scope and supplier boundaries](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) governs new work. [Supplier technical discovery](SUPPLIER_TECHNICAL_DISCOVERY_CHECKLIST.md) tracks written answers still needed. Older plans below preserve their dated assumptions, implementation evidence and tests; conflicting supplier selection, wallet authority and fixed build sequence claims are superseded.

For the researched API-versus-turnkey responsibility map and supplier-neutral build order, read [Turnkey supplier/Rovva ownership and build plan](TURNKEY_SUPPLIER_ROVVA_OWNERSHIP_AND_BUILD_PLAN.md). It keeps wallet, payment, sportsbook and ELS authority conditional on written specifications.

For the next deep internal engineering work, use [Rovva internal control plane build plan](ROVVA_INTERNAL_CONTROL_PLANE_BUILD_PLAN.md). It inventories existing controls and stages reference tracing, evidence, exceptions, reconciliation, the ELS lab and recovery without building a second sportsbook or committing to a production wallet owner.

The [IC-0 source and reference audit](IC0_SOURCE_AND_REFERENCE_AUDIT.md) maps the current deposit, withdrawal and bet evidence, identifies code-level traceability gaps, and states what remains unverified without a scratch PostgreSQL record trace.

For the current chronological developer-API, supplier-sandbox, and Ethiopia real-money gate plan, read [ETHIOPIA_API_TO_LICENSE_EXECUTION_PLAN.md](ETHIOPIA_API_TO_LICENSE_EXECUTION_PLAN.md). It specifies the next coding task and separates fake-money work from unverified launch dependencies.

For the next financial-control task, use [WALLET_AND_BET_AUDITABILITY_PLAN.md](WALLET_AND_BET_AUDITABILITY_PLAN.md). It defines the audit-first scope, user-scoped wallet and bet records, lifecycle invariants, UI consistency, reconciliation, and fake-money-only exit criteria, with Kenya as a systems reference and Ethiopia-specific requirements kept as open legal gates.

Read [CURRENT_STATE_AND_RECOVERY_PLAN.md](CURRENT_STATE_AND_RECOVERY_PLAN.md) for the 4 October code-and-test audit, current verification failure, concrete integration gaps, and prioritized repairs. Its fresh test results take precedence over older completion claims; it supplements the build/own/buy strategy below.

Read [IMPLEMENTATION_TIMELINE.md](IMPLEMENTATION_TIMELINE.md) first for dated,
verified milestones, including the historical sportsbook replay build.

For the current product status, completed interface work, missing screens, completion criteria, and recommended next steps, read [ROVVA_PRODUCT_SKELETON_STATUS.md](ROVVA_PRODUCT_SKELETON_STATUS.md). Treat it as the living progress reference and update it after meaningful product milestones.

Now that a real backend (`rovva-bet-backend`) exists alongside the frontend, read [ROVVA_SYSTEM_ROADMAP.md](ROVVA_SYSTEM_ROADMAP.md) for the historical, ordered plan covering both repositories — auth, multi-tenancy, the Groups/Squads API, real odds, settlement automation, real-time updates, admin/audit tooling, production hardening, payments, and licensing. Its 28 September status snapshot is superseded by the implementation timeline and the current build/own/buy plan below.

Before making material product or backend decisions, read [SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.md). It is the VS Code-friendly source copy. The original [Word document](SPORTSBOOK_SIMULATION_BUILD_ROADMAP.docx) is retained as the formatted reference.

Read [ETHIOPIA_PRODUCT_INTENT_AND_FREE_DATA.md](ETHIOPIA_PRODUCT_INTENT_AND_FREE_DATA.md) for the current product intent, the global sports-data scope with an Ethiopia-focused launch, the local fake-money/replay boundary, researched no-cost sports-data and odds options, and the modular supplier strategy. It records that the goal is full operational rehearsal before launch—not small-user demand validation—and that a full white-label is not the default.

Read [BUILD_OWN_BUY_LAUNCH_PLAN.md](BUILD_OWN_BUY_LAUNCH_PLAN.md) for the current, dependency-ordered build/own/buy decision: what Rovva controls, how to test each capability in fake-money development, what to procure for a possible licensed launch, and the explicit real-money activation gates. Use its exit criteria for new work; older roadmap status snapshots are historical.

Before changing the public web shell, navigation, market shelves, cards, right rail, or footer, read [ROVVA_DESKTOP_APP_SHELL_SPEC.md](ROVVA_DESKTOP_APP_SHELL_SPEC.md). It records the desktop reference inspection, translates the useful interaction patterns into Rovva's sportsbook model, and includes an implementation prompt and acceptance checklist.

This roadmap is the project reference for the pre-license, fake-money simulator. Its key constraints are:

- Build a fixed-odds football vertical slice before exchange or hybrid modes.
- No real-money deposits, withdrawals, custody, or wagering.
- Treat the ledger, bet receipts, settlement records, and audit events as append-only.
- Use deterministic replay, fixed-point money and odds arithmetic, and idempotent domain operations.
- Buy commodity data where practical; own the control, risk, ledger, audit, and behavioral-data layers.

The current frontend is a prototype only. Do not represent it as a live, licensed betting product.
