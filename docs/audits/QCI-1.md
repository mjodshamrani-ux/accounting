# QCI-1 — Local Diagnostic Contract, Authoritative Boundary Instrumentation, and 12-Workspace Report Preview

- **Date:** 2026-12-11
- **Release baseline:** `main@f06b1c3b` (Release `0.4.62`, engine `0.3.26-experimental`, worker channel `mizan-accounting-v1`)
- **Design & environment inputs:** [QCI-0](QCI-0.ar.md) (`docs/qci-roadmap@90cca64d`), [QCI Roadmap](../roadmap/quality-continuous-improvement.ar.md), and `chore/antigravity-onboarding@f549345c`
- **Combined development baseline:** `feat/qci-1@1fa86787` + `b3201c87` (preserves the `RELEASE-0.4.62` anchor in [CURRENT-PLAN.ar.md](../CURRENT-PLAN.ar.md))
- **Scope:** QCI-1 local-only implementation. **No** network transmission, backend endpoints, external SDKs, CSP relaxation (`connect-src 'none'` intact), telemetry consent UI activation, deployment, or QCI-2 work.

---

## 1. Architecture & Authoritative Boundaries

All QCI-1 code is strictly local, strictly in-memory, fail-closed on validation, and fail-silent toward accounting workflows:

| Module | Responsibility |
| --- | --- |
| [lib/qci/schema.ts](../../lib/qci/schema.ts) | Closed QCI v1 enums (`workspace`, `operation`, `phase`, `subfamily`, `status`, `error_code`, `category_code`, `format`, size/row/duration buckets, `example_state`), total quantizers, single-read-snapshot `isPlainStrictObject` (Proxy TOCTOU defense), `validateQciAttemptEvent`, `validateQciDiagnosticReport`, `buildQciDiagnosticReport`, `parseAndValidateQciReportJson` (2,048-byte UTF-8 cap, duplicate JSON key and nested-object rejection), and round-trip validated `serializeQciDiagnosticReport`. |
| [lib/qci/errors.ts](../../lib/qci/errors.ts) | `WeakMap`-backed non-mutating error tagging (`tagQciError`, `tagQciBusyError`, `isQciBusyError`, `classifyQciError`, `extractWorkerReadinessCode`). Never parses arbitrary or localized error strings; falls back to `unknown` / `UNKNOWN`. |
| [lib/qci/action-map.ts](../../lib/qci/action-map.ts) | Explicit mapping for all 81 worker actions in [lib/reconciliation/worker.ts](../../lib/reconciliation/worker.ts) (drift-tested) plus fail-safe `extractSafePayloadBuckets` reading only extension token, total byte length, and row count. |
| [lib/qci/lifecycle.ts](../../lib/qci/lifecycle.ts) | In-memory ring buffer (`MAX_IN_MEMORY_EVENTS = 20`), 128-bit random `attempt_nonce`, bounded `${nonce}:${kind}` idempotency deduplication, read-only logical-operation counters (`getLogicalOperationCounts()`), separated error/result per-workspace attribution (`buildReportForWorkspace`), pre-read refusal classifier (`recordQciPreReadRejection`), and visible result status classifier (`classifyQciVisibleResult`). |
| [lib/reconciliation/worker-client.ts](../../lib/reconciliation/worker-client.ts) | Authoritative worker boundary hooks wrapped in fail-silent `try/catch`: ignores `ready` control calls and `REQUEST_BUSY`, classifies `REQUEST_CANCELLED`, `WORKER_TIMEOUT`, `WORKER_CRASH`, `WORKER_MESSAGE_ERROR`, `WORKER_POST_FAILED`, `REQUEST_BINDING_INVALID`, `RESPONSE_VALIDATION_FAILED`, typed `ImportDiagnosticError` (`PDF_IMAGE_CONTENT`, `PDF_NO_EXTRACTABLE_TEXT`), and closed worker `readiness.code` (`FORMAT_INVALID`, `FORMAT_AMBIGUOUS_UNRESOLVED`). Preserves all 2,443 mutation anchors verbatim. |
| [lib/reconciliation/client.ts](../../lib/reconciliation/client.ts) | Tags and records `ENGINE_LOAD_FAILED` (`engine_version: 'unknown'`) when dynamic worker engine loading fails. |
| [components/deferred-workspace.tsx](../../components/deferred-workspace.tsx) | Records `WORKSPACE_LOAD_FAILED` (`engine_version: 'unknown'`) and mounts `<QciDiagnosticReport variant="error">` on lazy chunk failure across all 11 deferred workspaces. |
| [lib/i18n/qci-report.ts](../../lib/i18n/qci-report.ts) | Contains strictly the 19 owner-approved Arabic UI strings (11 initial + 8 final-acceptance) plus the existing approved close label from [lib/i18n/locales/ar.ts](../../lib/i18n/locales/ar.ts), with matching English copy. |
| [components/qci-diagnostic-report.tsx](../../components/qci-diagnostic-report.tsx) & [components/qci-diagnostic-report.css](../../components/qci-diagnostic-report.css) | Closed-by-default secondary trigger (`variant="error"` / `variant="result"`), native `<dialog open>` local preview, Escape focus restoration, selectable approved reasons, explicit Copy (`navigator.clipboard.writeText`) and Download (`Blob`) actions with accessible `<output aria-live="polite">` feedback (`copied`, `downloaded`, `copy_failed`), zero extra palette colors, `>= 13px` typography, `44px` touch targets, hidden in `@media print`. |

### Error-Classification & Attribution Invariants

1. **Empty-file classification:** Zero-byte files (`size <= 0`) classify as `status: 'invalid_input'`, `code: 'EMPTY_FILE'` (distinct from `INPUT_FILE_LIMIT` for `size > maxBytes` and `UNSUPPORTED_FORMAT` for non-empty rejected extensions).
2. **Logical-operation counting & deduplication:** Each logical user/worker attempt emits at most one `started` and one `terminal` event per 128-bit `attempt_nonce`. Multi-request workflows (such as multi-file example/compare flows and `stock-pdf` multi-step restore across the 11 multi-request workspaces) execute inside `qciLifecycle.runLogicalOperation(...)` so all sequential inner `workerTask` calls settle under a single logical attempt (`started: 1, terminal: 1, deduplicated: 0`) while preserving the failing step's phase and quantized file buckets. `ready` control handshakes, `REQUEST_BUSY` rejections, PDF progress updates, duplicate settlement calls, and stale/late replies after cancellation emit zero additional logical attempts.
3. **Attribution across retries, cancellations, workspace switches, subfamilies, and stale results:**
   - A successful retry (including a successful `read` retry) updates `latestCompletedSeq` and supersedes older failures for that workspace so a subsequent local UI error without a failing worker call never inherits a stale timeout or crash code.
   - Visible result attribution (`latestResultBySubfamily`) records only completed `compare` and `restore` operations keyed by `subfamily` (`default`, `bank-statement-pdf`, `bank-adjustment`, `stock-pdf`, etc.), so subsequent `read`, `save`, `export`, `decision`, or `assistant` calls, cancelled operations, or other subfamilies never overwrite the visible result's diagnostic attribution.
   - Generic `'read'` requests capture their workspace at attempt start and settle strictly under that workspace even if the user switches tabs mid-flight; other workspaces receive zero cross-contamination.
   - `classifyQciVisibleResult` enforces a closed allowlist of authoritative engine completion statuses (`ready`, `matched`, `review`, `cleared`, `reviewed`, `consistent`, `consistent-with-evidence`, `reconciled-with-evidence`, `movements-consistent`, `balances-consistent`, `difference`, `inconsistent`, `needs-review`), maps `source-error` to `blocked_by_contract / READ_FAILED`, and preserves `unknown / UNKNOWN` for `held`, `blocked`, `missing`, `empty`, `undefined`, or any unrecognized status.

---

## 2. Workspace Coverage (12 / 12 + Startup/Load)

- **Pilots (validated first):** Supplier ([app/page.tsx](../../app/page.tsx)), Bank ([components/bank-workspace.tsx](../../components/bank-workspace.tsx), [components/bank-statement-workspace.tsx](../../components/bank-statement-workspace.tsx), [components/bank-adjustment-workspace.tsx](../../components/bank-adjustment-workspace.tsx)), Payment Allocation ([components/allocation-workspace.tsx](../../components/allocation-workspace.tsx)).
- **Extended across remaining 9 workspaces:** Customer AR ([components/ar-workspace.tsx](../../components/ar-workspace.tsx)), Single-Account Clearing ([components/clearing-workspace.tsx](../../components/clearing-workspace.tsx)), GL/TB ([components/gl-tb-workspace.tsx](../../components/gl-tb-workspace.tsx)), TB & Financial Position ([components/tb-financial-workspace.tsx](../../components/tb-financial-workspace.tsx)), Intercompany ([components/intercompany-workspace.tsx](../../components/intercompany-workspace.tsx)), Payment Gateway ([components/payment-gateway-workspace.tsx](../../components/payment-gateway-workspace.tsx)), Inventory ([components/inventory-register-workspace.tsx](../../components/inventory-register-workspace.tsx)), Fixed Assets ([components/fixed-assets-workspace.tsx](../../components/fixed-assets-workspace.tsx)), Payroll ([components/payroll-workspace.tsx](../../components/payroll-workspace.tsx)).
- **Startup & lazy load:** [lib/reconciliation/client.ts](../../lib/reconciliation/client.ts) (`ENGINE_LOAD_FAILED`) and [components/deferred-workspace.tsx](../../components/deferred-workspace.tsx) (`WORKSPACE_LOAD_FAILED`).

---

## 3. Mandatory CI Gate Integration

Three unconditional, fail-fast gates are wired into [package.json](../../package.json), [.github/workflows/pages.yml](../../.github/workflows/pages.yml) (`jobs.build.steps`, preserving all frozen `0.4.43` workflow steps unchanged), and [scripts/check-source-family-ci.mjs](../../scripts/check-source-family-ci.mjs) (`required`):

- `pnpm test:agents-hooks` — Antigravity hook settings and negative-control tests ([scripts/agents-hook.test.mjs](../../scripts/agents-hook.test.mjs)).
- `pnpm test:qci` — QCI-1 strict schema/adversarial/PBT, privacy-canary, 81-action completeness, logical counting, deduplication, and attribution tests ([tests/qci-core.test.ts](../../tests/qci-core.test.ts)).
- `pnpm test:browser:qci` — End-to-end 12-workspace diagnostic preview, approved Arabic copy/feedback, Bank unsupported-format canary, Allocation zero-byte `EMPTY_FILE` canary, Clearing workspace-switch isolation, zero storage/cookies, zero external/POST requests, and 390px mobile EN LTR check ([scripts/qci-1-browser.mjs](../../scripts/qci-1-browser.mjs)).

---

## 4. Before / After Performance & Bundle Weight

Measured locally on Node `v24.19.0`, pnpm `11.19.0`, Playwright `1.62.1` (`chromium-1234`):

| Metric | Before QCI-1 (`b3201c87` / `f549345c`) | After QCI-1 | Notes |
| --- | --- | --- | --- |
| `pnpm test:startup-weight` files | 15 | 15 | Unchanged |
| `pnpm test:startup-weight` raw bytes | `1,891,003 B` | `1,926,336 B` | `+35,333 B` |
| `pnpm test:startup-weight` gzip bytes | `569,011 B` | `578,218 B` | `+9,207 B` (`71,782 B` below `650,000 B` budget) |
| `dist/assets/worker-engine-Dl_L39DM.js` | `5,174.73 kB` (`1,552.96 kB` gzip) | `5,174.73 kB` (`1,552.96 kB` gzip) | **0 B delta (byte-for-byte unchanged)** |
| `pnpm test:browser:performance` (20k CSV / XLSX) | — | `11.32s` CSV / `21.59s` XLSX | All 8 stages completed & exports verified |

---

## 5. Independent Reviews & Local Verification Summary

- **Independent Accounting Review:** `PASS WITH NOTES` (zero engine, oracle, export, or Arabic copy defects). All 4 notes resolved and regression-tested (visible non-completion result states, stale completion isolation on error reports, empty-file classification updated to `EMPTY_FILE`, `WORKSPACE_LOAD_FAILED` `engine_version: 'unknown'`).
- **Independent Security Review:** `PASS WITH NOTES` (zero Critical/High issues; zero privacy, CSP, network, or storage regressions). All 4 findings + 2 notes resolved and regression-tested (safe `unknown/NONE` coercion + render guard + validated download filename, fail-silent instrumentation wrapping, single-read Proxy TOCTOU defense, synchronous `create()` crash settlement).
- **Local Verification Executed:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:qci`, `pnpm test:agents-hooks`, `pnpm test:claude-skills`, `pnpm test:source-families:ci`, `pnpm test:mutation-anchors` (73 gates, 2,443 anchors), `pnpm test:mutation-runner` (22/22), `pnpm test:ar-scope-details:mutations` (26/26 actual product mutants killed including both `worker-client.ts` anchors), `pnpm test:hard-cases` (EVAL-1), `pnpm build`, `pnpm test:startup-weight`, `pnpm test:browser:qci` (12/12 workspaces + canaries), `pnpm test:browser` (34/34), `pnpm test:browser:result-hierarchy` (48/48), `pnpm test:browser:ux-census` (0 defects, `7/7/8` palette), `pnpm test:browser:ux-census:start` (45/45 inputs), `pnpm test:browser:startup-readiness`, `pnpm test:browser:workspace-loading`, `pnpm test:browser:performance`, and all 4 `public-content-check` modes (`public-content-check.test.mjs`, clean `git archive HEAD --source`, `--source-export`, and `--dist`).

---

## 6. Remaining Limitations & Open Gates Before QCI-2

1. **Live Antigravity IDE host-loop hook enforcement (unverified):** `.agents/hooks.json` and `.agents/hooks/protect-recorded-evidence.mjs` passed automated tests (`pnpm test:agents-hooks`, 6/6) and direct script-level negative controls (`deny` on frozen originals, `ask` on recorded oracles/results, `{}` on ordinary/new files), but **live Antigravity IDE host-loop interception of `edit_file`/`write_file` remains unverified** because no active workspace was mounted in the implementation session.
2. **Remote CI on PR #50:** Remote GitHub Actions CI passed 62/62 required jobs on `f62abb05` (`deploy` skipped on PRs); this targeted final-review commit is pushed to PR #50 for full remote CI verification on its exact head.
3. **Out of scope for QCI-1 (strictly inactive):** No telemetry network transmission, no opt-in consent UI, no backend ingestion/D1/Workers, no CSP changes, and no QCI-2..QCI-7 implementation.
