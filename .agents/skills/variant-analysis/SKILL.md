---
name: variant-analysis
description: >-
  Hunts for other instances of a bug already found — variants of one root cause
  across a codebase. Use immediately after a vulnerability, accounting/reader
  defect, privacy gap, or bad pattern turns up in one workspace or module and
  the question becomes where else it occurs. Also for generalizing one known
  instance into a systematic search or Semgrep/CodeQL pattern and triaging
  look-alike candidates against the root cause. Not for initial discovery with
  no known bug in hand.
---

# Variant Analysis

> Pinned upstream source: [trailofbits/skills](https://github.com/trailofbits/skills) @ `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` ([CC-BY-SA-4.0](../licenses/trailofbits-CC-BY-SA-4.0.txt), see [provenance](../PROVENANCE-trailofbits.md)). Adapted for Antigravity and Tarasuf: Claude-only workflow JS and non-JS/Python query templates were excluded.

Find the other instances of a bug you have already found. One root cause usually has several
manifestations, and in Tarasuf they often repeat across sibling workspaces, `*-io.ts` adapters,
Worker bindings, or review sections.

## When to Use

- A defect or vulnerability has been confirmed and you need to search all 12 workspaces and shared helpers for similar instances
- Building or refining systematic search patterns (ripgrep, Semgrep, CodeQL) for a root-cause family
- Triaging look-alike candidates against a proven root cause

## When NOT to Use

- Initial discovery with no confirmed bug in hand
- General PR review without a specific known pattern (use `differential-review`)

## The Five Steps

Read the reference for a step when you reach it.

1. **Understand the original issue.** Extract the root cause — why the code is wrong, not what it does — and enumerate expansion axes (related identifiers, sibling domains, data-type edge cases).
   → [references/root-cause.md](references/root-cause.md)
2. **Create an exact match.** Write a search pattern matching ONLY the known instance and confirm it hits before generalizing.
3. **Generalize one element at a time.** Climb the abstraction ladder one change at a time, reading all matches after each step; stop when more than half the matches are noise.
   → [references/searching.md](references/searching.md)
4. **Triage.** Inspect every candidate in context, test boundary/null/empty cases, and classify real variants with severity and evidence.
   → [references/triage.md](references/triage.md)
5. **Report and prevent regression.** Record confirmed variants, dead-end patterns, and a regression test or lint/CI guard.
   → [references/reporting.md](references/reporting.md)

For large sweeps across many workspaces, fan out independent expansion axes across read-only `research` subagents and consolidate triage centrally.

## What Makes Hunts Fail

1. **Narrow scope** — searching only the workspace where the original bug appeared
2. **Pattern too specific** — missing sibling wrappers or helper aliases
3. **One manifestation only** — chasing a single symptom instead of the root cause
4. **Happy-path triage** — skipping null, empty, and boundary cases
5. **Generalizing too fast** — changing multiple pattern elements at once

## Resources

- **Report template**: [resources/variant-report-template.md](resources/variant-report-template.md)
- **Semgrep (JS/TS, Python)**: [javascript.yaml](resources/semgrep/javascript.yaml), [python.yaml](resources/semgrep/python.yaml)
- **CodeQL (JS/TS, Python)**: [javascript.ql](resources/codeql/javascript.ql), [python.ql](resources/codeql/python.ql)
