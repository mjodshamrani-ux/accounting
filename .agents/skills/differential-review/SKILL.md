---
name: differential-review
description: >-
  Performs security- and regression-focused differential review of PRs, commits,
  and diffs. Adapts depth to change size, uses git blame for historical context,
  calculates blast radius by counting callers, checks test coverage of modified
  code, models adversarial scenarios for high-risk changes, and produces a
  structured markdown report. Use when reviewing a diff for security/privacy
  regressions, removed guards, or untested high-risk paths.
---

# Differential Security Review

> Pinned upstream source: [trailofbits/skills](https://github.com/trailofbits/skills) @ `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` ([CC-BY-SA-4.0](../licenses/trailofbits-CC-BY-SA-4.0.txt), see [provenance](../PROVENANCE-trailofbits.md)). Adapted for Antigravity and Tarasuf: Claude-specific frontmatter and agent namespaces were removed; Tarasuf accounting and privacy contracts take precedence.

Security-focused code review for PRs, commits, and diffs.

## Core Principles

1. **Risk-First**: Focus on privacy/network boundaries, CSP/iframe/Worker isolation, validation removal, accounting invariants, and external inputs
2. **Evidence-Based**: Back every finding with git history, exact file/line references, and concrete failure or attack scenarios
3. **Adaptive**: Scale to diff size (SMALL / MEDIUM / LARGE)
4. **Honest**: Explicitly state coverage limits and confidence level
5. **Output-Driven**: Produce a clear, structured review report

## Rationalizations (Do Not Skip)

| Rationalization | Why It's Wrong | Required Action |
|---|---|---|
| "Small PR, quick review" | Critical regressions fit in 2 lines | Classify by RISK, not line count |
| "I know this codebase" | Familiarity breeds blind spots | Build explicit baseline context |
| "Git history takes too long" | History reveals why guards existed | Never skip `git blame` on removed checks |
| "Blast radius is obvious" | Transitive callers get missed | Count callers across workspaces |
| "No tests = not my problem" | Missing tests elevate regression risk | Flag explicitly and raise severity |
| "Just a refactor, no impact" | Refactors break invariants | Treat as HIGH until proven LOW |

## Quick Reference

### Codebase / Diff Strategy

| Scope | Strategy | Approach |
|---|---|---|
| SMALL (<20 files) | DEEP | Read all touched deps, full `git blame` |
| MEDIUM (20–200) | FOCUSED | 1-hop deps, priority files |
| LARGE (200+) | SURGICAL | Critical security/privacy/accounting paths |

### Risk Level Triggers

| Risk Level | Triggers |
|---|---|
| HIGH | CSP/network/telemetry/consent, Worker protocol, validation/guard removal, accounting/export/session contracts, CI gate edits |
| MEDIUM | Business logic, state changes, new schemas/APIs |
| LOW | Pure comments, isolated docs, cosmetic formatting |

## Workflow Overview

`Pre-Analysis → Phase 0: Triage → Phase 1: Code Analysis → Phase 2: Test Coverage → Phase 3: Blast Radius → Phase 4: Deep Context → Phase 5: Adversarial Modeling → Phase 6: Report`

## Decision Tree

- **Full phase-by-phase methodology (Phases 0–4)**: read [methodology.md](methodology.md)
- **High-risk adversarial attacker modeling (Phase 5)**: read [adversarial.md](adversarial.md) (or delegate an isolated Phase 5 pass to a read-only `research` subagent using `adversarial.md`)
- **Vulnerability and regression patterns**: read [patterns.md](patterns.md)
- **Final report structure and formatting (Phase 6)**: read [reporting.md](reporting.md)

## Red Flags (Stop and Investigate Immediately)

- Removed code originating from a `fix`, `security`, `DEV-*`, or privacy-guard commit
- Weakened CSP directives, relaxed manifest/allowlist checks, or removed validation without an equivalent replacement
- New network calls, external URLs, or storage writes in financial workspaces
- High blast radius (shared helper used across multiple workspaces) combined with HIGH risk

## When NOT to Use

- Greenfield code with no baseline diff
- Pure formatting changes with verified zero behavioral diff
- Documentation-only edits (use `tests/docs-status.test.ts` and `public-content-check.mjs` instead)
