# Testing and verification

Final-remediation checks were executed by Codex (AI), using Node.js 24.22.3 on Windows and Playwright 1.62.1 / Chromium 151.0.7922.34 for browser checks. Raw records are retained privately and excluded from the public edition. Scripts reproduce the checks without those records.

## Reproduce

From the repository root, with ports 8800–8802 free:

```sh
node tools/verify-inventory.cjs
node tests/run.cjs
node tests/browser.cjs
node tests/docs.cjs
```

The core suite uses Node built-ins. Browser/document checks require an existing Playwright installation. If needed, use `npm install --no-save --package-lock=false playwright@1.62.1` and `npx playwright install chromium`. This is a test-only dependency, not an application dependency.

Suites write raw output outside the repository to the operating system temporary directory under `campus-food-link-results`. Supply a private output directory as the first argument to retain it elsewhere. `NODE_PATH` may select an existing Playwright installation; `CFL_CHROMIUM` may select an installed Chromium. Selected screenshots are not rewritten by default. Stop interactive servers before the browser suite, which starts and stops its own server.

## Unique checks and repeated execution

| Suite | Unique checks per execution | Final execution policy |
|---|---:|---|
| Logic | 16 groups / 83 assertions | One run |
| Independent expected values | Regenerated object compared with retained fixture | One run |
| Server security | 43 checks | Three runs; repetitions are not additional unique checks |
| Delivery/restart | 18 checks | Two runs; repetitions are not additional unique checks |
| Browser | 56 assertions | One run |
| Document layouts | 56 assertions across seven HTML files at 375px and 1280px | One run |

The old harness counted the same combined report comparison three times. It now records one group containing seven independent fixture cases comparing all three report families. The unconditional pass was removed. These current totals supersede the earlier portfolio tally without rewriting historical academic results.

Browser checks assert rendered aggregate values, a Campus Grill row filtered to October 20–21, 2026, and its displayed criteria. They also check focus after Clear Order, demo cancellation and replacement, plus fulfillment, refunds, validation, persistence, storage failure and mobile ordering. A stale-tab lost update is a known limitation, not a passing concurrency check.

Records identify executor, timestamps, runtime, commands, exit codes and expected/actual results. Raw timestamps use UTC; user-facing dates use America/Guatemala. No cross-suite combined pass percentage is calculated. An earlier delivery execution completed only 3/5 rapid restart cycles (17/18 checks); the failure is preserved privately. Its isolated reproduction passed all 18. Final repeat disposition appears in the release notes.

JavaScript syntax was checked with `node --check`. Lint was not run because no linter is configured. No type-check command was run. No build was performed: this static application has no compilation step.

## Historical boundary and coverage limits

Academic R4.1 remains 59 executed cases, 57 unconditional passes and two deviations. Adopted successor definitions TC-012-S1 and AT-X1-S1 remain distinct from predecessors. The informational vulnerable-server control was not rerun. The report PDF exports the corrected portfolio source; it does not recreate the original academic DOCX or establish its original page count.

Scripted keyboard checks and emulated widths do not establish full screen-reader, physical-device, human usability, load, production-security or concurrent-tab qualification.

## Synchronized public release

The final selection has 67 public files, 65 inventory payload entries and 66 manifest entries. The approved corrected report is 78 pages; the preserved presentation is ten slides with a ten-page PDF viewing edition. `.gitattributes` preserves exact checkout bytes. All ten JavaScript entry points are syntax checked. [Sanitized execution summary](verification-results.json) · [Release summary](release-summary.md) · [Release notes](release-notes.md).
