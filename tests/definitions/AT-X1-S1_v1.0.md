> Historical adopted definition, retained for traceability. For this portfolio edition, use the current MANIFEST_SHA256.txt and the commands/results in docs/testing.md. Historical package paths and original hashes below describe the frozen academic package. Delivery-checker changes in this edition add failure diagnostics only. New execution is reported separately; earlier deviations remain unchanged.

# AT-X1-S1, version 1.0 (successor to AT-X1)

**Status: ADOPTED prospectively by the Product Owner on 2026-10-28 (decision DEC-20261028-U9-TEST-035).** It does **not** replace or rewrite AT-X1. The original AT-X1 definition, its result and deviation DEV-R41-01 are unchanged. Use AT-X1-S1 for R4.1 and later; report it under its own ID and version.

| Field | Content |
|---|---|
| Successor ID and version | AT-X1-S1, v1.0 |
| Predecessor | AT-X1, R4 acceptance test definition (`evidence/inputs/R4_ACCEPTANCE_TEST_DEFINITIONS.md` in the accepted package), unchanged. Original expectation: 43 PASS, 0 FAIL from `security_check.js`; `serve.js` hash unchanged; R4 serves exactly index.html, script.js and styles.css |
| Superseding correction | DEF-R4-03: R4.1 authorization permitted a server change (chunked, back-pressure-aware body writing; validation unchanged). `serve.js` `37d5efbd…` became `d3fef1fa…` |

## Procedure and expected results (run from the root of the package under test)
1. `sha256sum tools/serve.js tools/security_check.js tools/delivery_check.js` equals the values in that package's `BUILD_IDENTITY.md` (accepted package: `d3fef1fa…`, `fdba2418…`, `c3b94069…`), and `tools/security_check.js` is byte-identical to the R4 checker.
2. `node tools/serve.js app <port>` serves exactly `index.html`, `script.js` and `styles.css` and refuses every other path (traversal, encoded traversal, the canary file, disallowed methods, bad Host), as covered by the 43 security checks.
3. `node tools/security_check.js`: 43 PASS, 0 FAIL, on at least 3 runs.
4. `node tools/delivery_check.js`: 18 PASS, 0 FAIL, on at least 2 runs (complete, byte-identical delivery of `script.js` including for `Connection: close` clients; repeated start and stop).
5. Control (informational): `node tools/delivery_check.js historical_reference/serve_R3_revised_and_R4.js` fails, showing the defect the change corrected.

Result: Pass only if steps 1 to 4 all hold.

## Existing supporting evidence (not a result of this version)
Author's fresh runs in the accepted package (`evidence/current_verification/`, `evidence/current_verification_rev2/`): security 43/43, delivery 18/18, control fails; DEF-R4-03 root cause; independent QA security 43/43 and delivery 18/18 as reported by the Product Owner. No AT-X1-S1 execution result exists yet as a named test.
