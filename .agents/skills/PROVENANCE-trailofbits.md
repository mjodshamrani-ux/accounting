# External Skills Provenance — Trail of Bits (`trailofbits/skills`)

- **Upstream repository:** https://github.com/trailofbits/skills
- **Pinned commit:** `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` (2026-12-10)
- **License:** Creative Commons Attribution-ShareAlike 4.0 International (`CC-BY-SA-4.0`)
- **Verbatim license copy:** [licenses/trailofbits-CC-BY-SA-4.0.txt](licenses/trailofbits-CC-BY-SA-4.0.txt)
- **License SHA-256:** `7abe19ec9bb73b36141b999b861d24ad855e808bafe0f81e84cce28556f6c297`

## Precedence & Security Review

All five skills were inspected offline prior to integration:
- **Zero executable scripts or runtime dependencies** were imported.
- **Zero product or lockfile changes** were introduced.
- Every imported file was scanned with `scripts/public-content-check.mjs` (`scanText`) and checked for hidden/bidirectional Unicode characters prior to copy.
- Tarasuf governing contracts (`AGENTS.md`, `docs/reference/ACCOUNTING-CONTRACT.ar.md`, `docs/reference/QUALITY.ar.md`, `docs/PUBLIC-SOURCE-POLICY.ar.md`, `.claude/rules/*`) always take precedence over external skill guidance.

## Selective Integration Matrix

| Skill | Integrated into `.agents/skills/` | Modifications (CC-BY-SA-4.0 notice) | Excluded from Upstream |
|---|---|---|---|
| `property-based-testing` | `SKILL.md` + 5 `references/*.md` | Removed non-standard `effort` frontmatter; added Tarasuf dependency-approval note | `evals-extra/` (test fixtures/Solidity), `agents/openai.yaml`, SVG mark |
| `sharp-edges` | `SKILL.md` + 7 `references/*.md` (`auth-patterns`, `case-studies`, `config-patterns`, `crypto-apis`, `lang-javascript`, `lang-python`, `language-specific`) | Stripped Claude-only `allowed-tools` frontmatter; pruned language links to integrated guides | 9 non-Tarasuf language guides (C/C#/Go/Java/Kotlin/PHP/Ruby/Rust/Swift; `lang-swift.md` also contained an invisible Unicode char), Claude-only `agents/sharp-edges-analyzer.md`, `openai.yaml`, SVG mark |
| `variant-analysis` | `SKILL.md` + 4 `references/*.md` + `resources/variant-report-template.md` + JS/Python Semgrep & CodeQL templates | Replaced Claude-only `/variant-analysis:variants` workflow mention with Antigravity subagent guidance | Claude-only `workflows/variants.js`, `tests/` (including Gradio patch), C++/Go/Java templates, `openai.yaml`, SVG mark |
| `differential-review` | `SKILL.md` + `methodology.md`, `adversarial.md`, `patterns.md`, `reporting.md` | Stripped Claude-only `allowed-tools` frontmatter; replaced Claude-only `subagent_type` note with Antigravity `research` subagent guidance | Claude-only `commands/diff-review.md`, `agents/adversarial-modeler.md`, `openai.yaml`, SVG mark |
| `insecure-defaults` | Antigravity-native `SKILL.md` + all 6 pure-data `references/*.{md,json}` pairs | Upstream has no `SKILL.md` (ships Claude-only `commands/audit.md` + `workflows/audit.js`); wrote an Antigravity-native `SKILL.md` implementing the upstream 4-phase / 5-step-refutation procedure over the verbatim reference corpora | Claude-only `workflows/audit.js`, `commands/audit.md`, `tests/` |
