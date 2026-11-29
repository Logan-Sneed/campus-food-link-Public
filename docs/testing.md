# Testing and verification

The portfolio release was reviewed and exercised separately from its implementation preparation. Automated checks use fictional data and disposable browser contexts; they are not human usability testing or production certification. The original academic result remains historical: 59 executed cases, 57 unconditional passes and two deviations. It is not added to the new totals below.

## Reproduce

Requires Node.js 20+. From a disposable checkout with free loopback ports 8800–8802:

```sh
node tools/verify-inventory.cjs
node tests/run.cjs
```

The suites use Node built-ins; the optional browser suite needs Playwright and Chromium:

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install chromium
node tests/browser.cjs
```

An existing Playwright installation can be selected through NODE_PATH, and CFL_CHROMIUM may select an installed Chromium executable. No personal paths are embedded. The final verification used Node.js 24.18.0 on Windows and Chromium 151.0.7922.34. The release is a static application: no build step, application dependency or API key is required.

## Executed results

| Check | Verified result |
|---|---|
| JavaScript syntax | Seven entry points parse |
| Logic and financial/lifecycle guards | 16 groups, 83 named checks pass |
| Independently generated expected values | Seven dataset cases match retained fixture |
| Local-server security | 43 checks pass per run, three runs |
| Asset delivery and server lifecycle | 18 checks pass per run, two runs |
| Browser | 54 assertions pass |
| Responsive documentation | Seven HTML documents at 375, 768 and 1440 pixels; 21 checks pass |

See [machine-readable release results](verification-results.json) and [release summary](release-summary.md). Test output is written under ignored evidence/. Browser screenshots are written to evidence/screenshots/ and do not overwrite the curated docs/assets images. Verify the release inventory before tests and dependency installation. Original private test evidence remains preserved separately; the public edition includes a concise result record rather than all internal logs.

The revised logic harness compares each of seven complete report datasets once, then covers boundaries, validation, financial reconciliation, fulfillment, refunds, ownership, role checks and demo reset. It removes duplicated report summaries and an unconditional placeholder from the previous 18-group/80-entry harness. The new 83 count means named checks, several of which compare multiple fields; it is not an atomic-assertion count. A deliberately altered expected report value is verified to fail the relevant test.

Browser coverage includes ordering, the $12.25 reference order, persisted reload, terminal fulfillment, exactly-once refund, all report views, UTC date validation, an exact Campus Grill filter (six orders and $38.25 net for October 20–21, 2026), demo confirmation/cancel, unavailable items, one-vendor carts, insufficient balance, 375/768/1280 layouts, mobile submission, keyboard focus, active hover contrast and safe handling of supported storage failures. The added keyboard checks cover clearing the cart and loading/canceling demo data.

## Adopted successor tests

TC-012-S1 v1.0: candidate role controls, invalid login, fulfillment states, terminal immutability, Vendor ordering refusal and repeat-preparation refusal are exercised. AT-X1-S1 v1.0: required server/delivery steps pass; the optional historical vulnerable-server control was not rerun. Definitions are retained in tests/definitions. Predecessor deviations are not rewritten.

## Limits

Stale tabs can overwrite newer localStorage state; use one tab and one origin/profile. This was reproduced and remains an explicit limitation. Nested record/reference corruption is not fully validated. Browser emulation is not physical-device testing; a screen-reader audit, true browser zoom, every keyboard route and alternative browser engines are not comprehensively verified. No full WCAG, concurrency, load or production-security certification is claimed.

Lint was not run because no linter is configured. No type-check command was run because none is configured. No build was run because no compilation step exists. Syntax checks are reported separately from lint/type checking.
