---
name: sharp-edges
description: >-
  Identifies error-prone APIs, dangerous configurations, and footgun designs
  that enable security or privacy mistakes. Use when reviewing API designs,
  configuration schemas, CSP/bridge boundaries, consent flags, or evaluating
  whether code follows fail-closed and pit-of-success principles.
---

# Sharp Edges Analysis

> Pinned upstream source: [trailofbits/skills](https://github.com/trailofbits/skills) @ `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` ([CC-BY-SA-4.0](../licenses/trailofbits-CC-BY-SA-4.0.txt), see [provenance](../PROVENANCE-trailofbits.md)). Adapted for Antigravity and Tarasuf: non-applicable language references and Claude-specific frontmatter were omitted.

Evaluates whether APIs, configurations, and interfaces are resistant to developer misuse. Identifies designs where the "easy path" leads to insecurity or silent failure.

## When to Use

- Reviewing API or schema design decisions (including QCI DTOs, CSP/iframe bridges, Worker protocols)
- Auditing configuration schemas for dangerous options or silent fail-open defaults
- Evaluating cryptographic, authentication, or session boundaries
- Reviewing any code that exposes security- or privacy-relevant choices

## When NOT to Use

- Routine implementation bugs (use standard code review)
- Pure accounting semantics (use `tarasuf-accounting-review`)
- Performance optimization

## Core Principle

**The pit of success**: Secure usage should be the path of least resistance. If developers must understand subtle invariants, read documentation carefully, or remember special rules to avoid vulnerabilities or privacy leaks, the API has failed.

## Rationalizations to Reject

| Rationalization | Why It's Wrong | Required Action |
|---|---|---|
| "It's documented" | Developers miss docs under pressure | Make the secure choice the default or only option |
| "Advanced users need flexibility" | Flexibility creates footguns | Provide safe high-level APIs; hide primitives |
| "It's the caller's responsibility" | Blame-shifting; you designed the footgun | Remove the footgun or make misuse unrepresentable |
| "Nobody would actually do that" | Callers trigger edge cases in production | Assume maximum caller confusion |
| "It's just a configuration option" | Config is code; wrong configs ship | Validate configs strictly; reject dangerous combinations |
| "We need backwards compatibility" | Insecure defaults cannot be grandfathered | Deprecate loudly; enforce fail-closed migration |

## Sharp Edge Categories

1. **Algorithm/Mode Selection Footguns**: Parameters letting untrusted input or callers pick weak/none modes.
2. **Dangerous Defaults**: Zero/empty/null/negative values or booleans that silently disable verification, caps, or consent checks.
3. **Primitive vs. Semantic APIs**: Raw strings/bytes/numbers for distinct security or financial concepts that can be swapped without type errors.
4. **Configuration Cliffs**: Unvalidated constructor parameters, typo-tolerant flags, or dangerous combinations accepted silently (see [references/config-patterns.md](references/config-patterns.md#unvalidated-constructor-parameters)).
5. **Silent Failures**: Booleans ignored by callers, empty `catch` blocks, fallback values substituted on parse errors, or fail-open verifiers.
6. **Stringly-Typed Security**: Comma-separated permissions, arbitrary scope/code strings instead of closed allowlist enums, or concatenated URLs/SQL.

## Four-Phase Workflow

### Phase 1: Surface Identification

Map security- and privacy-relevant APIs, developer choice points, and configuration schemas (env vars, JSON schemas, Worker messages, consent state).

### Phase 2: Edge Case Probing

For each choice point, probe:
- **Zero / empty / null / undefined / `[]` / `{}`**
- **Negative / `NaN` / `Infinity` / oversized values**
- **Type confusion** (swappable parameters, prototype keys like `__proto__`)
- **Defaults** (is the omitted state strictly fail-closed / opt-out?)
- **Error paths** (does a thrown error or malformed payload bypass the gate?)

### Phase 3: Threat Modeling

Evaluate against three adversaries:
1. **The Scoundrel**: Actively tries to disable security/privacy via config, spoofed origins, or malformed payloads.
2. **The Lazy Developer**: Copy-pastes first example and skips docs.
3. **The Confused Developer**: Swaps arguments or forgets to check a return value.

### Phase 4: Validate Findings

For each sharp edge: construct a minimal synthetic reproduction, verify real security/privacy impact, and propose a misuse-resistant fix.

## Severity Classification

| Severity | Criteria | Examples |
|---|---|---|
| Critical | Default or obvious usage is insecure | `verify: false` default; opt-in defaults enabled |
| High | Easy misconfiguration breaks security | Wildcard `postMessage` targetOrigin; fail-open validator |
| Medium | Unusual but possible misconfiguration | Negative timeout or `0` limit meaning unlimited |
| Low | Requires deliberate misuse | Obscure internal parameter combination |

## References

- **Cryptographic APIs**: [references/crypto-apis.md](references/crypto-apis.md)
- **Configuration Patterns**: [references/config-patterns.md](references/config-patterns.md)
- **Authentication/Session**: [references/auth-patterns.md](references/auth-patterns.md)
- **Real-World Case Studies**: [references/case-studies.md](references/case-studies.md)
- **JavaScript / TypeScript**: [references/lang-javascript.md](references/lang-javascript.md)
- **Python**: [references/lang-python.md](references/lang-python.md)
- **Combined Language Quick Reference**: [references/language-specific.md](references/language-specific.md)
