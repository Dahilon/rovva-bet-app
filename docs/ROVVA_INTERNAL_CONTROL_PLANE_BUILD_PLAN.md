# Rovva internal control plane: what to build before supplier integration

Decision draft — 19 October 2026. Owner: Rovva engineering/operations. This plan is **fake-money and supplier-neutral**. It does not authorize real-money betting or Chapa Live, choose the production wallet owner, define an Ethiopian tax rule, or claim ELS integration. Read [current scope](PRODUCT_SCOPE_AND_SUPPLIER_BOUNDARIES.md) and [supplier/Rovva boundary](TURNKEY_SUPPLIER_ROVVA_OWNERSHIP_AND_BUILD_PLAN.md) before implementing. Supplier documentation and legal discovery run in parallel; actual connections are later.

## 0. Executive decision

The next project is **not another bet simulator, ledger, sportsbook grading engine, or squad screen**. Build a small internal control plane that can answer five operational questions for any customer operation:

1. What was requested, accepted, rejected, changed or left unknown?
2. Which system is authoritative for each fact, and what immutable reference/evidence supports it?
3. Did our own records agree with one another and with independent external records at a defined cutoff?
4. Who owns any exception, what action is safe next, and who approved a correction?
5. Can we recover, export and explain the same history after a crash, outage or supplier change?

This control plane remains useful whether a purchased turnkey platform owns the player wallet or Rovva ultimately operates one. **Its projections never become a second spendable balance.** The primary goal is accurate operations and evidence, not a visually impressive back-office dashboard.

## 1. Existing assets and gaps (read-only code/document review)

| Area | Current asset | Gap to close; do not rebuild existing asset |
|---|---|---|
| Identity boundary | `server/security/requestPrincipal.js`, `routePolicy.js`, owner-scoped store methods | Named staff roles, action-level grants, privileged-session requirements and read/export audit are not yet a complete operator system. |
| Money test harness | PostgreSQL migration `013_ledger_state_machine.sql`, `server/ledger/`, payment simulator | Double-entry ledger and verifier exist for the local fake-money path. A balanced ledger does not reconcile processor or bank cash. It is not a production wallet decision. |
| Payment/ticket durability | `financial_transactions`, `financial_transaction_events`, `webhook_inbox`, `bet_operations`, `original_settlement_receipts` | References are spread across domains. No unified, permissioned case trace or complete independent source-to-report comparison. |
| Exceptions/audit | `reconciliation_items`, `audit_events`, `GET /api/operator/reconciliation` | A queue endpoint exists, but full assignment, evidence review, approval and immutable case chronology do not. Closing an item does **not** post money. |
| ELS lab | Specifications in [launch master plan §9.5–9.8](BETCONSTRUCT_ROVVA_LAUNCH_MASTER_PLAN.md) and [numbered plan §4](ROVVA_NUMBERED_DELIVERY_SPECIFICATION.md) | Transactional reporting outbox, independent verifier, mock receiver and staff evidence view are plans, not implemented/certified. |
| Supplier integration | Local sportsbook test provider, Chapa Test interface | No BetConstruct certification or confirmed wallet protocol; Chapa checkout initialization is not a complete sandbox pass. Do not invent either API. |

The implementation worktree contains uncommitted changes. Re-read the current files/tests before making a schema edit; preserve other work and use isolated PostgreSQL `_test` databases for acceptance. JSON replay proves UI behavior, not financial integrity. Existing tests establish their named scenarios only; no fresh test execution is claimed in this planning document.

## 2. Research basis: engineering principles, not borrowed obligations

| Primary source | What it establishes | Rovva inference and limit |
|---|---|---|
| [Monzo, processing payments safely](https://monzo.com/blog/2022/02/08/processing-payments-safely-at-scale) | Coherence checks find impossible internal states; reconciliation compares independent systems; breaks need acknowledgement/evidence. | Build both internal invariant checks **and** external-record comparisons. A green ledger verifier is not proof of money in a processor/bank. We are not copying Monzo's private architecture. |
| [AWS, transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) | A DB commit plus separate notification is a dual-write failure risk; consumers must expect duplicate delivery. | Commit Rovva-owned reportable events with their source changes. For supplier-owned records, ingest authenticated evidence and compare; we cannot atomically write into a supplier's database. |
| [Stripe, webhooks](https://docs.stripe.com/webhooks) and [Chapa, webhooks](https://developer.chapa.co/integrations/webhooks) | Providers deliver asynchronous notifications that require authentication, replay safety and provider-specific verification. | Build a generic inbox/evidence contract, but use each provider's *actual* signing/version/verification rules only after supplied docs; Stripe is not Chapa or BetConstruct. |
| [OWASP API1: object authorization](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) | Guessable or client-supplied record IDs require object-level authorization. | Case search, exports and evidence downloads must enforce customer/staff scope server-side, not rely on a hidden UI button. |
| [OpenTelemetry, context propagation](https://opentelemetry.io/docs/concepts/context-propagation/) | Trace context connects work across requests/services, with cautions for external headers and sensitive baggage. | Carry a non-secret correlation ID through Rovva request, event, job and case records; never put phone, key, token or national ID in trace baggage. |
| [PostgreSQL, PITR](https://www.postgresql.org/docs/current/continuous-archiving.html) and [NIST CSF 2.0](https://www.nist.gov/news-events/news/2024/02/nist-releases-version-20-landmark-cybersecurity-framework) | Backup/recovery and govern–identify–protect–detect–respond–recover are explicit operational practices. | Test restore and reconciliation, not merely backup creation; adopt proportionate controls for a small team, not a premature microservice platform. |
| [KRA interconnection](https://www.kra.go.ke/news-center/press-release/1958-betting-sector-records-30-revenue-growth-as-kra-interlinks-firms-to-tax-system) and [Danish Gambling Authority technical requirements](https://spillemyndigheden.dk/en-us/businesses-and-associations/games-which-require-a-licence/betting/technical-requirements) | Other jurisdictions use machine-readable betting evidence and protected regulator access under *their* rules. | Prepare source completeness, versioned exports and a local receiver; **do not copy** Kenyan tax rates, Denmark's SAFE/TamperToken, or imply an ELS specification. The [ELS site](https://els.gov.et/) does not supply a confirmed Rovva API contract here. |
| [UK Gambling Commission, third-party oversight](https://www.gamblingcommission.gov.uk/licensees-and-businesses/page/licensees-responsibilities-for-third-parties) | UK licensees retain oversight of contracted parties. | Useful contractual-control precedent, **not Ethiopian law**. Obtain local advice and written ELS/provider allocation. |

## 3. Architecture: one PostgreSQL-backed control plane, not a second sportsbook

```text
Rovva-owned committed operations ──┐
                                   ├─> reference/evidence registry ─> case timeline
Authenticated supplier/PSP records ┘               │                     │
                                                    ├─> coherence checks ├─> exception queue
Rovva-owned commits ─ transactional outbox ────────┤                     │
                                                    └─> reporting export ─> local mock receiver

Independent source inventory + provider/processor/bank fixtures
                  └─> reconciler ─> differences ─> reviewed case/close
```

Start as modules in the existing Node/PostgreSQL backend. Do not add Kafka, a warehouse, a new wallet or a separate “regulator service” merely to satisfy a diagram. A loopback-only mock receiver is a test tool. Keep read models rebuildable from source evidence; **do not call a copied balance authoritative**.

### 3.1 Canonical reference envelope (proposed contract, not existing schema)

Required for each normalized evidence item when applicable: `event_id`, `schema_version`, `environment`, `source_system`, `source_object_type`, `source_object_id`, `source_event_id_or_hash`, `rovva_user_id_or_pseudonym`, `aggregate_id`, `aggregate_version`, `operation_id`, `correlation_id`, `kind`, `state`, `occurred_at`, `received_at`, `effective_at`, `amount_minor`, `currency`, `supersedes_event_id`, `evidence_digest`, `validation_status`. A field may be explicitly `not_applicable` or `unknown`; never substitute a team name, local clock, request amount or UI selection for an absent supplier fact. Field requirements vary by event kind. Store raw provider payloads only in restricted, retained evidence storage after signature/size/schema checks; redact secrets and unnecessary personal data from general logs/cases.

Separate **observed** (“a request or callback arrived”), **verified** (“the authoritative source confirmed it”), **committed** (“Rovva's own state changed”) and **reported** (“an export was acknowledged”). These are not interchangeable. Model supplier result revisions and local compensating records as linked new evidence, never overwrite earlier history.

### 3.2 Source-of-truth matrix (fill before any implementation)

| Fact | Current development authority | Possible final authority | Rule |
|---|---|---|---|
| Accepted ticket/odds and result | Local controlled store/provider | Contracted sportsbook | Supplier-confirmed ID/version is required before claiming live acceptance/result. |
| Player spendable balance | Local PostgreSQL fake-money ledger | Supplier PAM **or** Rovva wallet | Exactly one writer/owner; never sum two independently spendable wallets. |
| External deposit/payout result | Internal simulator; Chapa Test unverified | Approved PSP/Chapa | Verified processor status does not automatically establish betting-wallet posting. |
| Bank cash/merchant settlement | Test fixture only | Bank/processor statements | Compare by reference and cutoff; ledger balance alone cannot prove cash. |
| Eligibility and restrictions | Dev identity/test policy | Contracted PAM/KYC + Rovva policy under legal terms | Backend must enforce restriction; source/decision owner explicit. |
| ELS report/acceptance | Mock receiver only | Authorized ELS interface if required | “Mock acknowledged” must never display “ELS accepted”. |

## 4. Build sequence with concrete acceptance evidence

### IC-0 — Audit and freeze the contract (first; 1–2 focused days, estimate)

Read existing route/store/schema/test coverage. Produce: source-of-truth matrix, reference field map, event inventory, trust boundaries, failure-mode register and baseline test manifest. Trace **existing** synthetic records without building another betting journey. Mark each record `local fixture`, `Chapa Test`, `supplier unknown` or `unavailable`. Identify an observed missing link before adding columns. No `rovva_dev` migration or reset for an audit.

**Exit:** From one existing test operation, an engineer can locate its account, financial transaction/ledger legs if any, audit event, payment/ticket reference and current exception. Every missing reference is recorded with a reproducible example. If this takes more than two days, cut scope to deposit + one ticket + one case.

### IC-1 — Linked evidence and read-only case timeline (next)

Implement a narrow registry/mapping of local IDs to external IDs and evidence, plus a permissioned timeline query. Reuse `audit_events`, payment/ticket tables and the webhook inbox; do not clone all rows into a new event-sourced database. Preserve event lineage and source versions. Add a case entity only if the existing reconciliation item cannot represent ownership, notes and chronology. Staff search by exact reference first; fuzzy personal-data search is later.

**Exit:** Support can trace one transaction and its state changes without database-console access; wrong-owner, support, finance and auditor roles see only authorized fields. Read/exports are logged. A missing supplier reference remains “not yet linked”, never guessed.

### IC-2 — Coherence checks and exception ownership

Run scheduled/repeatable checks over existing records: orphan payment intent, verified success with no designated wallet posting, duplicate provider reference, ticket marked final without source receipt, impossible state transition, pending operation beyond threshold, ledger/cache disagreement, outbox/report gap. Thresholds are **engineering settings**, not legal service limits. Open/update one stable exception per violated invariant; include first/last observed time, severity, source IDs, evidence, assigned owner, next action and escalation. No auto-money correction from a checker.

**Exit:** Deliberately corrupt/omit a scratch fixture: a named exception appears and survives restart; repair plus independent recheck closes the condition with an audit trail. A close-only button does not claim money moved. [Monzo's coherence/reconciliation distinction](https://monzo.com/blog/2022/02/08/processing-payments-safely-at-scale) motivates this separation.

### IC-3 — Durable intake, outbox and recovery

For Rovva-owned source writes, add a transactional outbox row in the **same PostgreSQL transaction**; for externally owned source events, verify provider-specific authenticity, store a deduplicated inbox record, query provider status where required, normalize and apply monotonically by source/version. A worker uses leases, bounded retries, stable IDs and explicit dead-letter/needs-review states. Crash after receiving but before ack, after DB commit but before send, and after receiver receipt but before local ack must all be recoverable. Never resend a payout or bet just because a worker timed out; first query by the original provider reference.

**Exit:** Duplicate, out-of-order, malformed, wrong-account and conflicting-payload fixtures cannot double-post or silently replace newer evidence. A real process kill/restart on a scratch PostgreSQL database loses no committed outbox record. The local mock receiver can be down and recover without new IDs. Supplier signatures remain placeholders until their actual protocol is supplied.

### IC-4 — Reconciliation and daily close

Use separate data sources: Rovva's local records, a controlled supplier ticket/settlement file, a controlled PSP transaction file and a controlled bank/merchant-settlement file. Match by stable references first, amount/currency/time-window second; never silently match by customer name. Distinguish in-flight timing differences from genuine mismatch. Define Africa/Addis_Ababa cutoff, versioned metric rules, opening/closing liabilities (if Rovva owns them), fees, and amendment procedure. Cash flow, betting turnover, winnings and GGR are different measures; do not hardcode Ethiopian tax treatment. Record source-file hash, cutoff, run ID, unmatched rows and reviewer approval.

**Exit:** Daily close totals are reproducible from identical inputs. One omitted, duplicated, late and wrong-amount line each produces a specific break; no break is hidden by netting plus and minus differences. A synthetic bank file proves only the algorithm, not actual funds. Replace fixture inputs with approved real feeds only after contract and permission.

### IC-5 — ELS reporting and integrity lab

Build versioned internal exports from verified/committed evidence, an independent source/export comparator, restricted batch manifests and a loopback-only mock receiver with acknowledged/rejected/retry states. Keep amendments for prior periods instead of overwriting. Test missing record, changed byte, duplicate receipt, out-of-order correction, receiver outage and replay from source. Hashes need an independently retained checkpoint and access controls; a DB-only hash chain can be rewritten by a privileged DB actor. Do not implement an `els.gov.et` call, invent mandatory fields/rates or label any mock result as regulator acceptance.

**Exit:** A second read-only verifier detects an intentionally omitted/altered source record and reproduces the export from its declared cutoff. ELS/local counsel later supplies actual schema, reporting cadence, identity mapping, tax bases, retention, operator identity and approval tests. Foreign precedents inform design only ([KRA](https://www.kra.go.ke/news-center/press-release/1958-betting-sector-records-30-revenue-growth-as-kra-interlinks-firms-to-tax-system), [Denmark](https://spillemyndigheden.dk/en-us/businesses-and-associations/games-which-require-a-licence/betting/technical-requirements)).

### IC-6 — Security, monitoring and recovery gate

Create named staff roles (support, investigator, approver, compliance, auditor, platform), least-privilege APIs, MFA for deployed privileged sessions, PII masking, access/export audit, environment separation, secret rotation and high-value rate limits. Instrument trace/correlation IDs and alerts for pending age, unowned cases, source lag, mismatch counts and outbox backlog—without tokens, phone numbers or bank details in logs. Restore a backup into an isolated environment; compare operations, outbox, cases and reconciled source references before any external resend. Set RPO/RTO only after a timed test and business decision.

**Exit:** Wrong-role direct API calls fail, export attempts are audited, one simulated outage creates an actionable alert, and restore/reconciliation results are recorded. Code rollback never deletes financial/evidence history. Rotate the previously exposed Chapa Test credentials before any further provider use.

## 5. Cross-cutting test matrix (all on isolated `_test` PostgreSQL)

| Fault or attack | Required observation |
|---|---|
| Identical external event delivered twice | One logical evidence record and one business effect; duplicate marked. |
| Same provider ID, different body | Quarantine/exception; never silently overwrite. |
| Old result arrives after newer revision | Original retained, latest authoritative version applied only under approved rules; no UI-score grading. |
| Accepted local change, outbox send lost | Committed outbox survives restart and sends with same ID. |
| Receiver accepted, acknowledgement lost | Safe duplicate delivery; one logical receiver receipt. |
| Payment/ticket status unknown | Case persists with original reference; no blind second payment/bet. |
| Ledger balances, provider file and bank file disagree | Specific break and named owner; internal balance alone not green. |
| Customer A guesses B's case/reference | 404/403 per role policy, no sensitive timing/data leak. |
| Staff closes exception without posting | Case audit changes; wallet remains unchanged. |
| Missing/altered report source record | Independent completeness/integrity check fails. |
| Backup restored before an external response | Query external status by original ref; do not automatically resend. |
| Production process sees dev/sim identity or fake funding | Startup/route rejects it. |

Every acceptance record includes database name, fixture source, case/event IDs, before/after state, expected/actual, verifier result, skipped tests and unresolved risks. A test pass with injected fixtures is **not** Chapa, BetConstruct, bank or ELS certification.

## 6. Code organization, sequencing and ownership

Proposed modules **only after IC-0 confirms the gap**: `server/operations/references.js`, `server/operations/cases.js`, `server/operations/checks.js`, `server/reporting/outbox.js`, `server/reporting/verify.js`, plus narrowly scoped SQL migrations and PostgreSQL tests. Prefer small additions to the existing modular monolith; never duplicate `server/ledger/` or turn `server/sim/`'s in-memory chat `outbox` into financial evidence. Keep integration adapters outside the core until actual schemas arrive.

Schema/ledger/store edits need a named owner and review because both repositories currently contain uncommitted work. A separate reviewer should approve any future money-moving exception resolution; a founder approving their own adjustment is not strong segregation of duties. Build read-only staff tooling before write/approval controls. Do not run migrations or tests against `rovva_dev` merely for this plan; use explicit scratch `_test` URLs and preserve backups.

## 7. Timebox and decision gates

| Time | Deliverable | Decision rule |
|---|---|---|
| Today/72 hours | IC-0 trace, source-of-truth matrix, first missing-link reproduction and code/test baseline. | If references already suffice, skip a new registry; proceed to case projection/checks. |
| Seven days | IC-1 one permissioned support trace plus IC-2 first three coherence checks. | If no cross-system trace can be built from current records, fix the exact missing reference before any dashboard. |
| Fourteen days | IC-3/IC-4 narrow durable outbox and synthetic multi-source reconciliation, including crash and duplicate tests. | If supplier wallet model is still unknown, report only independent evidence; no production balance posting. |
| Thirty days | IC-5 local ELS lab slice and IC-6 restore/role/monitoring drill; supplier technical and legal questions pursued in parallel. | Do not call it ELS- or provider-ready without actual specifications and written approvals. |

Estimates are planning targets for focused work, **not promises**; they exclude supplier access, licensing, full staff coverage and live integration. The first falsification criterion is architectural: if the chosen turnkey package will not export timely, complete ticket/wallet data and permit the custom frontend/support functions, this control-plane design must change before procurement. The second is operational: if we cannot reconstruct and reconcile one existing synthetic customer's records without manual guesses, adding more UI is premature.

## 8. Stop list

- No second wallet, odds engine, betting risk desk, grading system, cash-out price algorithm or invented supplier callback.
- No “automated daily reconciliation” claim without independent processor/bank inputs; fixture-only results are labelled.
- No customer personal data in general audit logs, traces or regulator mock payloads unless required and access-controlled.
- No reporting/event microservice fleet until the current Node/PostgreSQL design demonstrably fails a measured requirement.
- No simulated ELS approval, assumed Ethiopian tax rate, Chapa merchant approval or real-money feature flag activation.

**Current gate (21 October 2026):** IC-0 is validated against synthetic PostgreSQL `_test` records; see [the audit](IC0_SOURCE_AND_REFERENCE_AUDIT.md). G1–G3 remain open and must be shown as missing evidence/needs-review, not guessed. **Next executable item:** IC-1, beginning with an owner-scoped, read-only payment case trace by exact reference. Add staff access only with explicit action-level authorization and read/export audit; do not create another spendable balance.
