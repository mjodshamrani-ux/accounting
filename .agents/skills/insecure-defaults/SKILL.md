---
name: insecure-defaults
description: >-
  Audits files, directories, or a repository for insecure default configuration
  across six classes: fallback secrets, default credentials, fail-open security
  switches, weak cryptography, permissive access/CORS/headers, and debug
  leakage. Uses category corpora and a strict five-step refuting verifier so
  candidates are traced to real security sinks before reporting. Use when
  auditing Worker configs, QCI/ACC services, consent defaults, headers, or
  runtime configuration.
---

# Insecure Defaults Audit

> Pinned upstream source: [trailofbits/skills](https://github.com/trailofbits/skills) @ `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` ([CC-BY-SA-4.0](../licenses/trailofbits-CC-BY-SA-4.0.txt), see [provenance](../PROVENANCE-trailofbits.md)). Upstream ships this plugin as a Claude-only `Workflow` (`workflows/audit.js`); this Antigravity skill integrates its six audited reference corpora directly without Claude-only workflow scripts.

Audits a target scope for insecure default configurations and verifies reachability and security impact before reporting any finding.

## When to Use

- Auditing runtime configuration, CSP/HTTP headers, Cloudflare Workers, QCI gateway/intake code, consent toggles, or future ACC services
- Checking whether missing env vars, omitted flags, or fallback values fail open instead of fail closed

## When NOT to Use

- Fixed syntactic lint checks (use `oxlint`)
- Committed credential scanning (use `scripts/public-content-check.mjs` and dedicated secret scanners)

## Six Audit Categories

Load ONLY the relevant category pair(s) (`.json` seed patterns + `.md` Report-when / Skip-when discriminators):

| Category | Focus | References |
|---|---|---|
| Fallback secrets | `env.get('KEY') \|\| 'dev'` | [fallback-secrets.md](references/fallback-secrets.md), [fallback-secrets.json](references/fallback-secrets.json) |
| Default credentials | Hardcoded admin/default logins | [default-credentials.md](references/default-credentials.md), [default-credentials.json](references/default-credentials.json) |
| Fail-open switches | Omitted/error state disabling checks | [fail-open-security.md](references/fail-open-security.md), [fail-open-security.json](references/fail-open-security.json) |
| Weak crypto | MD5/SHA-1 for auth/passwords, weak PRNG | [weak-crypto.md](references/weak-crypto.md), [weak-crypto.json](references/weak-crypto.json) |
| Permissive access | Wildcard CORS/origins, broad permissions | [permissive-access.md](references/permissive-access.md), [permissive-access.json](references/permissive-access.json) |
| Debug leakage | Stack traces, raw errors, verbose logs | [debug-features.md](references/debug-features.md), [debug-features.json](references/debug-features.json) |

## Four-Phase Procedure

### 1. Recon

Profile the target scope: runtime stack (browser/Vite, Cloudflare Worker, Node scripts, Python), config wrappers that accept defaults, and deployment manifests (`.github/workflows/`, `_headers`, Wrangler configs). Note excluded fixtures/tests unless explicitly inside target scope.

### 2. Discover (Sweep — Do Not Judge Yet)

For each applicable category, read both `references/<id>.json` and `references/<id>.md`. Run the POSIX ERE seed patterns PLUS stack-derived patterns for the codebase's own config/env wrappers. Deduplicate candidates by `category:file:line` (keeping the same line separate if matched by two categories). Record any category where no derived patterns were added as a coverage gap.

### 3. Verify (Five-Step Refuting Verifier)

Start every candidate at `refuted = true` and stop at the first step that eliminates it (an incomplete trace remains refuted):

1. **Reachable in production?** (Exclude dead code, unreachable dev harnesses unless explicitly audited.)
2. **Does the insecure value actually run?**
   - *Configurable* (lookup with fallback): verify it does not fail-secure / throw when unset.
   - *Unconditional* (hardcoded insecure value): missing env var cannot refute it.
3. **Is the value actually insecure** under the category's **Report when / Skip when** criteria?
4. **Does it reach a security or privacy decision?** Cite the concrete sink file and line.
5. **Does deployment always supply a safe override?** (Configurable only: every manifest overriding it lowers severity; none overriding it is Critical; partial or unknown counts as reachable.)

For broad audits, fan out category sweeps/verifications across read-only `research` subagents (≤16 candidates per verification batch).

### 4. Report

State scope, coverage gaps, confirmed findings (file:line, category, configurable vs unconditional, sink trace, severity, remediation), and refuted candidates summary. "No candidates" is not proof of absence; state what was searched and what remained unexamined.
