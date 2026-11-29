# Security, privacy, rights, and operational limits

This is an educational demonstration. It has no production identity service, server authorization, real payment integration, database, trusted audit store, backup, or recovery service. Browser users can inspect credentials, call application functions and change localStorage. Server request checks protect local file delivery; they do not turn simulated roles into a security boundary.

Use fictional records only. The source deliberately displays fictional `campus.edu` demo identities. They are not contact addresses for real students or an invitation to authenticate externally. The only real personal name retained is the owner’s attribution, Logan Sneed. Instructor identity and the owner’s student email were removed from adapted materials. Peer discussions, personal profile, grading material, course originals, raw browser chrome, maintenance-console screenshots, original DOCX metadata and Git history are excluded.

## Storage and local operation

Use one tab and one browser profile/origin. A second tab holds stale in-memory data and can overwrite newer changes in localStorage. The test reproduced this; no reconciliation or tab-locking feature was added. Close other tabs before demonstrating.

Malformed JSON, absent required collection arrays, unavailable storage, and failed saves block the interface with a generic message and preserve stored bytes. A failed save can leave unsaved changes in memory; close the tab and resolve the underlying storage issue before reopening. The blocked UI does not promise a completed order/refund or reset damaged data. Nested record corruption is not fully validated.

Troubleshooting: close every demonstration tab; confirm the same address/profile; resolve browser storage restrictions or capacity; preserve saved data externally if it matters. Only in a disposable demonstration, and only after explicitly accepting loss of its stored data, remove this application’s key and reload:

```js
localStorage.removeItem('campusFoodLinkDB'); location.reload();
```

Never use `localStorage.clear()`. Loading the fixed demo fixture also replaces all current records and requires explicit in-app confirmation. Reload preserves saved records but ends login and drops the unsent cart. Administrator follow-up decisions are on-screen only.

## Candidate privacy review

The package review covers textual secret/credential patterns, personal paths, non-demo contact addresses, instructor references, Office XML/relationships/metadata, image metadata and visible selected images. Automated pattern scanning cannot prove the absence of every sensitive detail or establish ownership. Release checks and their boundaries are summarized in testing.md; original raw evidence remains privately preserved. Retained deck and historical planning images were visually inspected; their publication rights are still unresolved.

Known interface limits: some report columns require horizontal scrolling on desktop/tablet; mobile tables stack; disabled controls are intentionally visually muted. No screen-reader certification, comprehensive contrast audit, physical-device testing, or human usability study is claimed. Vendor menu editing and Administrator account/balance adjustment remain absent.

## Distribution and academic origin

The owner explicitly authorizes public release and affirms authorship/ownership of the selected materials. Course handouts, rubrics, templates, readings, discussions, grading information and private history are excluded. No open-source license or institutional endorsement is implied. See [attribution](../ATTRIBUTION.md).

The original Unit 9 repository DOCX's exact submitted identity and native-rendered pagination remain unverified. The PDF here is a rendering of the curated HTML adaptation and does not establish the original DOCX page count.
