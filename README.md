# CampusFoodLink+

A campus dining prototype that connects student ordering, vendor fulfillment, and operational reporting in one browser. Built as Logan Sneed’s individual IT499 capstone at Purdue Global, with AI-assisted implementation and verification.

An educational prototype with simulated identities, balances, and payments. Run it locally with Node.js; no live service is deployed.

![Student ordering screen](docs/assets/02-student-menu.png)

Campus dining was the project’s academic business scenario: fragmented ordering, limited balance visibility, inconsistent fulfillment, and little operational reporting. This prototype demonstrates the workflows; reductions in queues, wait times, or operating costs were never measured.

## What works

- **Students:** browse vendors and menus, review a single-vendor cart, submit against a simulated balance, and view current and previous orders.
- **Vendors:** manage their own orders through Order Placed → Preparing → Ready for Pickup → Completed, or reject eligible orders with one simulated refund.
- **Administrators:** view Vendor Order Volume, Peak Demand, and System Usage reports, filter by vendor and UTC dates, and load fictional demonstration data.
- **Persistence:** seven JSON collections saved in browser localStorage. Storage failures block the interface without resetting saved data.

![Vendor fulfillment](docs/assets/06-vendor-orders.png)

[View all eight screenshots](docs/screenshots.md) · [Final project report (PDF)](docs/final-project-report.pdf) · [Presentation (PDF)](docs/final-presentation.pdf) · [PowerPoint](docs/final-presentation.pptx)

## Run locally

Requires Node.js 20 or later. Release verification uses Node.js **24.22.3** and Chromium **151.0.7922.34** on Windows. No application dependencies, account registration, API keys, or build step.

```sh
node tools/serve.js app 8800
```

Open `http://127.0.0.1:8800/`. Keep the terminal open. Use **one tab**, the same browser profile, and the same address and port each time. `localhost`, other ports, and other browser profiles have separate data.

| Fictional role | Username | Password |
|---|---|---|
| Student | maria.chen@campus.edu | student |
| Vendor | tony.russo@campus.edu | vendor |
| Administrator | admin@campus.edu | admin |

A new origin starts with one vendor, three accounts, and no orders. For the larger demonstration, sign in as Administrator and use **Load demo data**, then confirm replacement. This deletes current prototype data and loads four vendors, ten accounts, and 29 orders. Sign out and try the other roles in the same tab. [User guides and troubleshooting](docs/user-guides.pdf).

## Technology and architecture

Plain HTML, CSS, and JavaScript; browser localStorage; a Node.js loopback static server. All application logic and simulated role checks run in the browser. The server delivers three static files and has no business API or database.

![Actual architecture](docs/assets/architecture.svg)

[Architecture and data model](docs/architecture-and-data.md) · [Delivered versus planned requirements](docs/requirements.md)

## Verification

From this folder:

```sh
node tools/verify-inventory.cjs
node tests/run.cjs
```

Release verification: **16/16 logic groups (83 named checks)**, independently regenerated expected values, **43/43 server security checks on three runs**, **18/18 delivery checks on two runs**, **56/56 browser assertions**, and **56/56 documentation layout checks**. Ten JavaScript entry points passed `node --check`. The revised logic count removes repeated summaries and an unconditional placeholder; named checks may compare multiple fields. [Results and coverage](docs/testing.md).

Optional browser suite, using an existing Playwright 1.62.1 installation and its Chromium browser:

```sh
node tests/browser.cjs
node tests/docs.cjs
```

Raw test output defaults to the operating-system temporary directory or a supplied private output directory; curated screenshots are preserved. Browser results, setup details, exact commands, successor test dispositions, and historical evidence boundaries are in [testing](docs/testing.md). Historical acceptance reported 59 cases, 57 unconditional passes, and two deviations; that is not a claim of 59 new executions.

## Project management case study

[Case study](docs/project-management.md) · [Charter](docs/charter.pdf) · [WBS](docs/wbs.pdf) · [RACI](docs/raci.pdf) · [Schedule](docs/schedule.pdf) · [Risk register](docs/risk-register.pdf) · [Decisions and lessons](docs/decisions-and-lessons.md)

The project demonstrates requirements analysis, scope control, architecture and data design, iterative corrections, traceability, and controlled acceptance. The RACI describes one person fulfilling multiple roles; it does not imply a staffed client team.

## Limits, origin, and attribution

This derivative starts from **R4.1 Final Handoff Revision 2**, accepted October 28, 2026 with documented limitations. The archive is preserved; the public repository preserves its public history without importing private academic Git history. Its bounded changes are in [the change log](docs/changes.md).

Login, authorization, balances, and refunds are simulated. Data is editable in the browser; simultaneous tabs can overwrite changes. Vendor menu editing and Administrator account/balance management are unimplemented. No real payments, production authentication, SQL database, backup service, or production scalability is provided. [Security and limitations](docs/security-and-limitations.md).

Logan Sneed defined and controlled scope, made business decisions, created management and design artifacts, directed corrections, reviewed evidence, and accepted the academic release. AI agents authored application code, assisted with documents, and executed recorded automated tests. This edition was curated, remediated, and self-verified by Codex; the separate auditor verifies the published result independently. Review and approval are distinct from manual authorship or execution. [Contribution and rights record](ATTRIBUTION.md).

**Licensing:** no blanket open-source license is granted. Owner attribution and distribution context are recorded in [ATTRIBUTION.md](ATTRIBUTION.md). [Security and limitations](docs/security-and-limitations.md) · [Release verification](docs/release-summary.md) · [Release notes](docs/release-notes.md) · [Report source](docs/final-project-report.html) · [File inventory](FILE-INVENTORY.json)
