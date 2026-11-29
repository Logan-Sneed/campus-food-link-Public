# Portfolio release summary

CampusFoodLink+ is an owner-authorized public educational browser prototype for Student ordering, Vendor fulfillment and Administrator reporting. This synchronization preserves public Git history and the accepted R4.1 Final Handoff Revision 2 origin. No application deployment or hosting is enabled.

The release selects exactly 67 public files: 65 inventory payload entries plus the inventory and manifest. The manifest covers 66 files, excluding itself. `.gitattributes` disables text normalization so Windows checkouts preserve the verified bytes. Raw evidence, private handoffs and detailed source provenance remain outside the repository; [source-provenance.json](../source-provenance.json) is a sanitized public summary.

Verification passed 16 logic groups / 83 assertions, seven independently regenerated expected-value cases, security 43/43 on each of three runs, delivery 18/18 on each of two runs, browser 56/56 and documentation 56/56. Repetitions are reported separately from unique checks. Ten JavaScript syntax checks passed. Node 24.22.3, Playwright 1.62.1, Chromium 151.0.7922.34 on Windows; executor Codex AI. These are implementation self-verification results, separate from the independent auditor. [Commands and sanitized results](verification-results.json) · [Reproduction and limits](testing.md).

An earlier delivery run returned 17/18 with three of five rapid restarts. Diagnostic reporting was added without weakening criteria. Its isolated reproduction and subsequent repeated runs passed; the earlier root cause remains unestablished. Raw history is preserved privately.

The [78-page corrected report](final-project-report.pdf) and its [HTML source](final-project-report.html) match the verified corrected packet. No content was added or removed to achieve pagination. Original academic DOCX pagination is not asserted. All six affected planning/guide PDF companions were regenerated and reviewed, with no source-word deficits or local filesystem links. The [ten-slide PowerPoint](final-presentation.pptx) and [ten-page PDF](final-presentation.pdf) retain the existing public presentation's design and meaningful content; the PDF uses rendered slide images.

Eight application screenshots, five historical planning/flow/wireframe PNGs, two SVG diagrams, requirements, guides and the project-management case study are retained. The polished README's PDF links, WBS legend clarification and owner-authorized presentation wording are preserved.

No open-source license was applied. Human direction, AI authorship and execution, educational origin and third-party scenario attribution remain explicit in [attribution](../ATTRIBUTION.md). Academic results remain 59 cases / 57 unconditional passes / two deviations.

Use fictional data and one tab. Authentication, authorization, balances and payments are simulations; storage is editable and concurrent tabs can lose writes. Vendor menu editing and Administrator account/balance management remain incomplete. Full accessibility, physical-device, human usability, cross-engine, production security and scalability qualification are not claimed. Lint, type check and build were not run: no corresponding tooling or compilation step is configured. [Release notes](release-notes.md) · [Limitations](security-and-limitations.md).
